package session

import (
	"fmt"
	"time"

	envelopev1 "github.com/TeamHermes-jhu/clueless/backend/internal/gen/envelope/v1"
	sessionv1 "github.com/TeamHermes-jhu/clueless/backend/internal/gen/session/v1"
	suggestionv1 "github.com/TeamHermes-jhu/clueless/backend/internal/gen/suggestion/v1"
)

const (
	// disproveRequestFmt asks a player to show a card that disproves a suggestion.
	disproveRequestFmt = "player %s suggested %s with the %s in the %s. Show a card to disprove it"
	// disproveGoneFmt tells the suggester that the asked player cannot answer.
	disproveGoneFmt   = "%s is not connected and cannot disprove your suggestion"
	disproveRevealFmt = "player %s shows you %v"
)

// requestDisprove asks one player to show a card that disproves a suggestion, and tells the
// suggester who was asked. The suggestion is sent along with the cards from the asked player's
// hand that may be shown, and their SuggestionResponse comes back to disprove.
//
// A disconnected player can never answer, so the request is cancelled instead of leaving the
// game waiting on them forever.
func (s *Session) requestDisprove(disproverID string, suggestion *suggestionv1.SuggestionRequest) {
	if !s.hasLiveClient(disproverID) {
		s.cancelDisprove(disproverID)

		return
	}

	s.suggestParentTurnTimeLeft = time.Until(s.turnDeadline)
	s.turnTimerPausedForDisprove = true
	s.resetTurnTimer(s.turnDuration)
	s.sendMessageTo(suggestion.GetPlayerId(), fmt.Sprintf(suggestPendingFmt, disproverID))

	s.sendMessageTo(disproverID, fmt.Sprintf(
		disproveRequestFmt,
		suggestion.GetPlayerId(),
		suggestion.GetCharacter().String(),
		suggestion.GetWeapon().String(),
		suggestion.GetRoom().String(),
	))

	s.sendTo(disproverID, envelopev1.Envelope_builder{
		DisproveRequest: suggestionv1.DisproveRequest_builder{
			Suggestion: suggestion,
			ValidCards: s.logic.GetDisproveOptions(),
		}.Build(),
	}.Build())
}

func (s *Session) broadcastSuggestionSettled(suggestionID int32, responderID string, hasCard bool) {
	s.broadcast(settledResponse(suggestionID, responderID, hasCard))
}

func (s *Session) sendSuggestionSettled(suggesterID string, reveal *suggestionv1.SuggestionResponse) {
	s.sendTo(suggesterID, envelopev1.Envelope_builder{SuggestionResponse: reveal}.Build())

	settled := settledResponse(reveal.GetSuggestionId(), reveal.GetResponderId(), reveal.GetHasCard())

	for id := range s.players {
		if id == suggesterID {
			continue
		}

		s.sendTo(id, settled)
	}
}

func settledResponse(suggestionID int32, responderID string, hasCard bool) *envelopev1.Envelope {
	return envelopev1.Envelope_builder{
		SuggestionResponse: suggestionv1.SuggestionResponse_builder{
			SuggestionId: new(suggestionID),
			ResponderId:  new(responderID),
			HasCard:      new(hasCard),
		}.Build(),
	}.Build()
}

// cancelDisprove drops the pending disprove request and tells the suggester that the asked
// player is gone. It does nothing when no request is pending.
func (s *Session) cancelDisprove(disproverID string) {
	suggesterID, suggestionID, cancelled := s.logic.CancelDisprove()
	if !cancelled {
		return
	}

	s.resumeParentTurnTimer()
	s.logger.Info("Cancelled disprove request", "disprover_id", disproverID)
	s.sendMessageTo(suggesterID, fmt.Sprintf(disproveGoneFmt, disproverID))
	s.broadcastSuggestionSettled(suggestionID, disproverID, false)
}

// disprove handles a player's answer to a disprove request.
func (s *Session) disprove(playerID string, resp *suggestionv1.SuggestionResponse) {
	result, err := s.logic.Disprove(playerID, resp)
	if err != nil {
		s.sendDisproveError(playerID, err.Error())

		return
	}

	s.resumeParentTurnTimer()

	var reveal string

	switch result.Reveal.WhichCard() {
	case suggestionv1.SuggestionResponse_Character_case:
		reveal = fmt.Sprintf(disproveRevealFmt, playerID, result.Reveal.GetCharacter())

	case suggestionv1.SuggestionResponse_Room_case:
		reveal = fmt.Sprintf(disproveRevealFmt, playerID, result.Reveal.GetRoom())

	case suggestionv1.SuggestionResponse_Weapon_case:
		reveal = fmt.Sprintf(disproveRevealFmt, playerID, result.Reveal.GetWeapon())
	}

	s.sendMessageTo(result.SuggesterID, reveal)

	s.broadcastMessage(result.Message)
	s.sendSuggestionSettled(result.SuggesterID, result.Reveal)
}

func (s *Session) resumeParentTurnTimer() {
	if !s.turnTimerPausedForDisprove {
		return
	}

	duration := s.suggestParentTurnTimeLeft
	s.suggestParentTurnTimeLeft = 0
	s.turnTimerPausedForDisprove = false
	s.resetTurnTimer(duration)
}

func (s *Session) resumeParentTurnTimer() {
	if !s.turnTimerPausedForDisprove {
		return
	}

	duration := s.suggestParentTurnTimeLeft
	s.suggestParentTurnTimeLeft = 0
	s.turnTimerPausedForDisprove = false
	s.resetTurnTimer(duration)
}

// rejectWhileDisproving refuses a turn action while a player still has to show a card.
// It reports whether it refused.
func (s *Session) rejectWhileDisproving(playerID string) bool {
	disprover, waiting := s.logic.GetPendingDisprover()
	if !waiting {
		return false
	}

	s.sendDisproveError(playerID, fmt.Sprintf("waiting for %s to show a card", disprover))

	return true
}

// sendDisproveError tells one player why their message was refused.
func (s *Session) sendDisproveError(playerID, reason string) {
	s.sendTo(playerID, envelopev1.Envelope_builder{
		Error: sessionv1.Error_builder{
			Error: new(reason),
		}.Build(),
	}.Build())
}
