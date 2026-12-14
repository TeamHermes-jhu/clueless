// Package session contains the session logic that encompasses a single game.
// Each Session maintains a list of Clients it can communicate with.
package session

import (
	"context"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"
	"google.golang.org/protobuf/encoding/protojson"

	"github.com/TeamHermes-jhu/clueless/backend/glm"
	envelopev1 "github.com/TeamHermes-jhu/clueless/backend/internal/gen/envelope/v1"
	sessionv1 "github.com/TeamHermes-jhu/clueless/backend/internal/gen/session/v1"
	suggestionv1 "github.com/TeamHermes-jhu/clueless/backend/internal/gen/suggestion/v1"
)

const (
	maxPlayers            = 6
	minimumPlayersToStart = 3

	startGameDelay = time.Second * 120

	gameFullAndAllSelectedMessage = "Game is full and all characters are selected. Starting game."
	gameTimerFmt                  = "%d/6 players. Game starts in %ds"
	playerCharactersFmt           = "Player %s character: %s"
	playerLocationFmt             = "player %s location: %s"
	playerHandFmt                 = "Your hand: suspects %v, rooms %v, weapons %v"

	suggestPendingFmt = "waiting for %s to disprove your suggestion"
	suggestNoneFmt    = "no one could disprove your suggestion"

	turnSeconds = 60

	maxChatMessageLength = 500
)

type inboundMessage struct {
	from string
	data []byte
}

type joinRequest struct {
	playerID string
	result   chan bool
}

type playerQuery struct {
	id     string
	result chan bool
}

type registerRequest struct {
	client *Client
	result chan bool
}

// Session is a stub for a session.
type Session struct {
	logger *slog.Logger

	id uuid.UUID

	players map[string]*Client

	join       chan joinRequest
	query      chan playerQuery
	register   chan registerRequest
	unregister chan string
	inbound    chan inboundMessage
	stop       chan struct{}
	joinOrder  []string
	started    bool
	logic      *glm.GameLogicManager

	suggestParentTurnTimeLeft  time.Duration
	turnTimerPausedForDisprove bool
	turnDuration               time.Duration
	turnTimer                  *time.Timer
	turnDeadline               time.Time
	turnTimeout                <-chan time.Time
}

// New creates a new session.
func New(l *slog.Logger) *Session {
	s := &Session{
		id:           uuid.New(),
		players:      make(map[string]*Client),
		join:         make(chan joinRequest),
		query:        make(chan playerQuery),
		register:     make(chan registerRequest),
		unregister:   make(chan string),
		inbound:      make(chan inboundMessage),
		stop:         make(chan struct{}),
		logic:        glm.New(),
		turnDuration: turnSeconds * time.Second,
	}

	s.logger = l.With("session_id", s.id)

	go s.run()

	return s
}

// GetID returns the Sessions uuid.
func (s *Session) GetID() uuid.UUID {
	return s.id
}

// HasPlayer reports if a player exists in this session.
func (s *Session) HasPlayer(id string) bool {
	result := make(chan bool)

	s.query <- playerQuery{id: id, result: result}

	return <-result
}

// Add reserves a spot in this Session for a player.
func (s *Session) Add(id string) bool {
	result := make(chan bool)

	s.join <- joinRequest{playerID: id, result: result}

	return <-result
}

// Register registers a client connection to this session.
func (s *Session) Register(c *Client) bool {
	result := make(chan bool, 1)
	s.register <- registerRequest{client: c, result: result}

	return <-result
}

// Shutdown gracefully shuts down the session.
func (s *Session) Shutdown(ctx context.Context) {
	s.broadcastMessage("Server is shutting down")

	for _, client := range s.players {
		if client != nil {
			client.Close(ctx)
		}
	}
}

func (s *Session) run() {
	var (
		ticker  *time.Ticker
		tickerC <-chan time.Time
		start   time.Time
		end     time.Time
	)

	for {
		select {
		case req := <-s.join:
			s.handleJoin(req)

			if ticker == nil && len(s.players) >= minimumPlayersToStart {
				start = time.Now()
				end = start.Add(startGameDelay)
				ticker = time.NewTicker(time.Second)
				tickerC = ticker.C
			}
		case q := <-s.query:
			q.result <- s.hasPlayer(q.id)
		case req := <-s.register:
			s.handleRegister(req)
		case id := <-s.unregister:
			s.handleUnregister(id)
		case msg := <-s.inbound:
			s.handleInbound(msg)
		case tick := <-tickerC:
			if len(s.players) >= minimumPlayersToStart && !s.started {
				s.broadcastMessage(fmt.Sprintf(gameTimerFmt, len(s.players), int(end.Sub(tick).Seconds())))

				if time.Since(start) >= startGameDelay {
					ticker.Stop()
					s.startGame()
				}
			}
		case <-s.stop:
			return
		case <-s.turnTimeout:
			s.turnTimedOut()
		}
	}
}

func (s *Session) handleJoin(req joinRequest) {
	s.logger.Info("Received join request", "player_id", req.playerID)

	if len(s.players) >= maxPlayers {
		s.logger.Info("Max players reached for session", "player_id", req.playerID)

		req.result <- false

		return
	}

	if s.started {
		req.result <- false

		return
	}

	if !s.hasPlayer(req.playerID) {
		s.joinOrder = append(s.joinOrder, req.playerID)
	}

	s.players[req.playerID] = nil
	req.result <- true
}

func (s *Session) hasPlayer(id string) bool {
	_, ok := s.players[id]

	return ok
}

func (s *Session) handleRegister(req registerRequest) {
	s.logger.Info("Received register request", "player_id", req.client.id)

	if _, ok := s.players[req.client.id]; !ok {
		req.result <- false

		return
	}

	s.players[req.client.id] = req.client
	req.result <- true

	s.sendCharacterSelections(req.client.id)
}

func (s *Session) handleUnregister(id string) {
	s.logger.Info("Received unregister request", "player_id", id)

	if c, ok := s.players[id]; ok && c != nil {
		close(c.send)
	}

	s.players[id] = nil

	if disprover, waiting := s.logic.GetPendingDisprover(); waiting && disprover == id {
		s.cancelDisprove(id)
	}
}

func (s *Session) handleInbound(msg inboundMessage) {
	s.logger.Info("Received inbound message request", "player_id", msg.from)

	var env envelopev1.Envelope
	if err := protojson.Unmarshal(msg.data, &env); err != nil {
		s.sendTo(msg.from, envelopev1.Envelope_builder{
			Error: sessionv1.Error_builder{
				Error: new("malformed message"),
			}.Build(),
		}.Build())

		return
	}

	if env.WhichPayload() == envelopev1.Envelope_SelectCharacter_case {
		s.selectCharacter(msg.from, env.GetSelectCharacter())

		return
	}

	if env.WhichPayload() == envelopev1.Envelope_GetSessionInfoRequest_case {
		s.viewSessionInfo(msg.from)

		return
	}

	if env.WhichPayload() == envelopev1.Envelope_GetCharacterForPlayerRequest_case {
		s.viewPlayerCharacter(msg.from, env.GetGetCharacterForPlayerRequest())

		return
	}

	if env.WhichPayload() == envelopev1.Envelope_Msg_case {
		s.broadcastChatMessage(msg.from, env.GetMsg().GetMsg())

		return
	}

	if !s.started {
		s.sendTo(msg.from, envelopev1.Envelope_builder{
			Error: sessionv1.Error_builder{
				Error: new("error game not started"),
			}.Build(),
		}.Build())

		return
	}

	switch env.WhichPayload() {
	case envelopev1.Envelope_ViewHand_case:
		s.viewHand(msg.from)

		return

	case envelopev1.Envelope_ViewLocations_case:
		s.viewLocations(msg.from)

		return

	case envelopev1.Envelope_ViewCharacters_case:
		s.viewCharacters(msg.from)

		return

	case envelopev1.Envelope_SuggestionResponse_case:
		s.disprove(msg.from, env.GetSuggestionResponse())

		return
	default:
	}

	if msg.from != s.logic.GetCurrentPlayer() {
		s.sendTo(msg.from, envelopev1.Envelope_builder{
			Error: sessionv1.Error_builder{
				Error: new("not your turn"),
			}.Build(),
		}.Build())

		return
	}

	if s.rejectWhileDisproving(msg.from) {
		return
	}

	s.handlePlayerTurnAction(&env)
}

func (s *Session) handlePlayerTurnAction(env *envelopev1.Envelope) {
	if env == nil {
		return
	}

	switch env.WhichPayload() {
	case envelopev1.Envelope_Move_case:
		s.move(env.GetMove())

		return

	case envelopev1.Envelope_Suggest_case:
		s.suggest(env.GetSuggest())

		return

	case envelopev1.Envelope_Accuse_case:
		s.accuse(env.GetAccuse())

		return

	case envelopev1.Envelope_EndTurn_case:
		s.endTurn()

		return
	}
}

func (s *Session) viewSessionInfo(playerID string) {
	sessionID := s.id.String()

	players := make([]string, 0, len(s.joinOrder))
	for id := range len(s.joinOrder) {
		players = append(players, s.joinOrder[id])
	}

	sessionStruct := sessionv1.Session_builder{
		SessionId: &sessionID,
		Players:   players,
	}.Build()
	s.sendTo(playerID, envelopev1.Envelope_builder{
		Session: sessionStruct,
	}.Build())
}

func (s *Session) viewHand(playerID string) {
	playerHand := s.logic.GetPlayerHand(playerID)
	s.sendTo(playerID, envelopev1.Envelope_builder{
		PlayerHand: playerHand,
	}.Build())
}

func (s *Session) viewLocations(playerID string) {
	for _, id := range s.joinOrder {
		s.sendMessageTo(playerID, s.getPlayerLocationMessage(id))
	}
}

func (s *Session) sendMessageTo(id, msg string) {
	s.sendTo(id, envelopev1.Envelope_builder{
		Msg: sessionv1.Message_builder{
			Msg: new(msg),
		}.Build(),
	}.Build())
}

func (s *Session) hasLiveClient(id string) bool {
	c, ok := s.players[id]

	return ok && c != nil
}

func (s *Session) viewCharacters(playerID string) {
	for _, loc := range s.joinOrder {
		playerCharacter := s.getPlayerCharactersMessage(loc)
		s.sendTo(playerID, envelopev1.Envelope_builder{
			Msg: sessionv1.Message_builder{
				Msg: new(playerCharacter),
			}.Build(),
		}.Build())
	}
}

func (s *Session) viewPlayerCharacter(playerID string, playerCharacter *sessionv1.GetCharacterForPlayerRequest) {
	character, _ := s.logic.GetPlayerCharacter(playerCharacter.GetPlayerIdRequested())
	s.sendTo(playerID, envelopev1.Envelope_builder{
		PlayerCharacter: sessionv1.PlayerCharacter_builder{
			PlayerIdRequested: new(playerCharacter.GetPlayerIdRequested()),
			Character:         new(character),
		}.Build(),
	}.Build())
}

func (s *Session) sendTo(id string, env *envelopev1.Envelope) {
	s.logger.Info("Sending message", "player_id", id, "message_type", env.WhichPayload().String())

	c, ok := s.players[id]
	if !ok || c == nil {
		return
	}

	data, _ := protojson.Marshal(env)

	select {
	case c.send <- data:
	default:
	}
}

func (s *Session) startGame() {
	s.logger.Info("Starting game", "players", len(s.players))
	s.started = true
	s.sendGameStartMessage()
	s.broadcastMessage("game is starting")
	s.logic.InitializeGameState(s.joinOrder)
	s.broadcastCharacterSelections()

	for _, playerID := range s.joinOrder {
		playerHand := s.logic.GetPlayerHand(playerID)
		playerHandMessage := fmt.Sprintf(playerHandFmt, playerHand.GetCharacters(), playerHand.GetRooms(), playerHand.GetWeapons())
		s.sendTo(playerID, envelopev1.Envelope_builder{
			Msg: sessionv1.Message_builder{
				Msg: new(playerHandMessage),
			}.Build(),
		}.Build())

		playerLocationMessage := s.getPlayerLocationMessage(playerID)
		s.sendTo(playerID, envelopev1.Envelope_builder{
			Msg: sessionv1.Message_builder{
				Msg: new(playerLocationMessage),
			}.Build(),
		}.Build())

		playerCharacterMessage := s.getPlayerCharactersMessage(playerID)
		s.sendTo(playerID, envelopev1.Envelope_builder{
			Msg: sessionv1.Message_builder{
				Msg: new(playerCharacterMessage),
			}.Build(),
		}.Build())
	}

	s.broadcastStartingLocations()

	turnMessage := s.logic.GetTurnMessage()
	s.broadcastMessage(turnMessage)
	s.broadcastTurnIndication()
}

func (s *Session) broadcastStartingLocations() {
	for _, playerID := range s.joinOrder {
		location := s.logic.GetPlayerLocation(playerID)
		if location == nil {
			continue
		}

		move := sessionv1.Move_builder{PlayerId: new(playerID)}.Build()
		if location.HasRoom() {
			move.SetRoom(location.GetRoom())
		} else {
			move.SetHall(location.GetHall())
		}

		s.broadcastMove(move)
	}
}

func (s *Session) broadcastMove(move *sessionv1.Move) {
	s.broadcast(envelopev1.Envelope_builder{Move: move}.Build())
}

func (s *Session) broadcastTurnIndication() {
	s.resetTurnTimer(s.turnDuration)
	s.broadcast(envelopev1.Envelope_builder{
		TurnIndication: sessionv1.TurnIndication_builder{
			CurrentPlayer: sessionv1.Player_builder{
				PlayerName: new(s.logic.GetCurrentPlayer()),
			}.Build(),
		}.Build(),
	}.Build())
}

func (s *Session) sendGameStartMessage() {
	sessionID := s.id.String()
	startGame := envelopev1.Envelope_builder{
		StartGame: sessionv1.StartGame_builder{
			SessionId: &sessionID,
		}.Build(),
	}.Build()
	s.broadcast(startGame)
}

func (s *Session) move(move *sessionv1.Move) {
	moveMessage, err := s.logic.Move(move)
	if err != nil {
		s.sendError(move.GetPlayerId(), err.Error())
		return
	}

	s.broadcastMessage(moveMessage)
	s.broadcastMove(move)
}

// suggest handles suggestion requests.
func (s *Session) suggest(suggestion *suggestionv1.SuggestionRequest) {
	result, err := s.logic.Suggest(suggestion)
	if err != nil {
		s.logger.Info("Rejected suggestion", "player_id", suggestion.GetPlayerId(), "reason", err.Error())
		s.sendError(suggestion.GetPlayerId(), err.Error())

		return
	}

	s.broadcastMessage(result.Announcement)

	s.broadcast(envelopev1.Envelope_builder{Suggest: suggestion}.Build())

	if result.Moved != "" {
		s.broadcastMessage(result.Moved)
		s.broadcastMove(sessionv1.Move_builder{
			PlayerId: new(result.MovedPlayerID),
			Room:     new(suggestion.GetRoom()),
		}.Build())
	}

	s.broadcastMessage(result.Resolution)

	// Nobody holds a suggested card, so the suggester hears about it right away.
	if result.DisproverID == "" {
		s.sendMessageTo(suggestion.GetPlayerId(), suggestNoneFmt)
		s.broadcastSuggestionSettled(suggestion.GetSuggestionId(), "", false)

		return
	}

	s.requestDisprove(result.DisproverID, suggestion)
}

func (s *Session) sendError(playerID, message string) {
	s.sendTo(playerID, envelopev1.Envelope_builder{
		Error: sessionv1.Error_builder{
			Error: new(message),
		}.Build(),
	}.Build())
}

// processes player's accusation and broadcasts the result.
func (s *Session) accuse(accusation *suggestionv1.AccusationRequest) {
	// Get playerID of the player who made the accusation.
	playerID := accusation.GetSuggestion().GetPlayerId()

	result, err := s.logic.Accuse(accusation)
	if err != nil {
		s.sendTo(playerID, envelopev1.Envelope_builder{
			Error: sessionv1.Error_builder{
				Error: new(err.Error()),
			}.Build(),
		}.Build())

		return
	}

	if result.Announcement != "" {
		s.broadcastMessage(result.Announcement)
	}

	// Everyone may see what was accused and how it turned out.
	s.broadcast(envelopev1.Envelope_builder{Accuse: accusation}.Build())
	s.broadcast(envelopev1.Envelope_builder{
		AccusationResponse: suggestionv1.AccusationResponse_builder{
			AccusationId: new(accusation.GetAccusationId()),
			IsCorrect:    new(result.IsCorrect),
		}.Build(),
	}.Build())

	if result.IsCorrect {
		for _, id := range s.joinOrder {
			s.sendTo(id, envelopev1.Envelope_builder{
				GameOver: sessionv1.GameOver_builder{
					PlayerId:                 new(playerID),
					IsMessageToWinningPlayer: new(id == playerID),
				}.Build(),
			}.Build())
		}

		s.broadcastMessage(fmt.Sprintf(
			"Player %s Wins! %s",
			playerID,
			s.logic.GetCaseFile(),
		))

		s.logic.EndGame()

		return
	}

	if s.logic.PlayersRemaining() > 1 {
		for _, id := range s.joinOrder {
			s.sendTo(id, envelopev1.Envelope_builder{
				EliminatedMessage: sessionv1.EliminatedMessage_builder{
					PlayerId:                    new(playerID),
					IsMessageToEliminatedPlayer: new(id == playerID),
					RemainingPlayers:            new(int32(s.logic.PlayersRemaining())),
				}.Build(),
			}.Build())
		}

		s.broadcastMessage(fmt.Sprintf(
			"Player %s has made an incorrect accusation and has been eliminated.",
			playerID,
		))
	}

	if s.logic.PlayersRemaining() == 1 {
		s.broadcastMessage("Only one player remains. Game Over!")

		winningPlayerID := ""

		for _, id := range s.joinOrder {
			if !s.logic.IsEliminated(id) {
				winningPlayerID = id
			}
		}

		for _, id := range s.joinOrder {
			s.sendTo(id, envelopev1.Envelope_builder{
				GameOver: sessionv1.GameOver_builder{
					PlayerId:                 new(winningPlayerID),
					IsMessageToWinningPlayer: new(id == winningPlayerID),
				}.Build(),
			}.Build())
		}

		s.logic.EndGame()

		return
	}

	s.endTurn()
}

func (s *Session) endTurn() {
	s.logic.AdvanceTurn()

	turnMessage := s.logic.GetTurnMessage()
	s.broadcastMessage(turnMessage)
	s.broadcastTurnIndication()
}

func (s *Session) getPlayerLocationMessage(playerID string) string {
	playerLocation := s.logic.GetPlayerLocation(playerID)

	if playerLocation == nil {
		return ""
	}

	if playerLocation.HasRoom() {
		return fmt.Sprintf(playerLocationFmt, playerID, playerLocation.GetRoom().String())
	}

	return fmt.Sprintf(playerLocationFmt, playerID, playerLocation.GetHall().String())
}

func (s *Session) getPlayerCharactersMessage(playerID string) string {
	playerCharacters, success := s.logic.GetPlayerCharacter(playerID)
	if !success {
		return ""
	}

	return fmt.Sprintf(playerCharactersFmt, playerID, playerCharacters.String())
}

func (s *Session) broadcastMessage(msg string) {
	s.logger.Info("Broadcasting message")

	s.broadcast(envelopev1.Envelope_builder{
		Msg: sessionv1.Message_builder{
			Msg: new(msg),
		}.Build(),
	}.Build())
}

func (s *Session) broadcastChatMessage(playerID, msg string) {
	text := strings.TrimSpace(msg)
	if text == "" {
		return
	}

	if runes := []rune(text); len(runes) > maxChatMessageLength {
		text = string(runes[:maxChatMessageLength])
	}

	s.logger.Info("Broadcasting chat message", "player_id", playerID)

	s.broadcast(envelopev1.Envelope_builder{
		Msg: sessionv1.Message_builder{
			Msg:      new(text),
			PlayerId: new(playerID),
		}.Build(),
	}.Build())
}

func (s *Session) broadcast(env *envelopev1.Envelope) {
	for id := range s.players {
		s.sendTo(id, env)
	}
}

func (s *Session) resetTurnTimer(duration time.Duration) {
	s.stopTurnTimer()
	s.turnTimer = time.NewTimer(duration)
	s.turnDeadline = time.Now().Add(duration)
	s.turnTimeout = s.turnTimer.C

	for _, id := range s.joinOrder {
		s.sendTo(id, envelopev1.Envelope_builder{
			TimeLeftUpdate: sessionv1.TimeLeftUpdate_builder{
				SecondsLeft: new(int32(duration.Seconds())),
			}.Build(),
		}.Build())
	}
}

func (s *Session) stopTurnTimer() {
	if s.turnTimer != nil {
		s.turnTimer.Stop()
	}

	s.turnDeadline = time.Time{}
	s.turnTimeout = nil
}

func (s *Session) turnTimedOut() {
	if disproverID, waiting := s.logic.GetPendingDisprover(); waiting {
		response, err := s.logic.RandomDisproveResponse()
		if err != nil {
			s.logger.Error("Could not automatically disprove suggestion", "error", err)
			s.cancelDisprove(disproverID)

			return
		}

		s.disprove(disproverID, response)

		return
	}

	s.broadcastMessage(fmt.Sprintf("player %s ran out of time", s.logic.GetCurrentPlayer()))
	s.endTurn()
}
