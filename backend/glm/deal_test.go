package glm_test

import (
	"fmt"
	"math/rand/v2"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/TeamHermes-jhu/clueless/backend/glm"
)

// TestDealCards checks that every player is dealt cards, that the deal is as even as possible,
// and that exactly one character, weapon and room (the case file) are left out of the deal.
func TestDealCards(t *testing.T) {
	const (
		numCharacters = 6
		numWeapons    = 6
		numRooms      = 9
		dealt         = numCharacters + numWeapons + numRooms - 3
	)

	for players := 2; players <= 6; players++ {
		for seed := range uint64(20) {
			t.Run(fmt.Sprintf("%d players seed %d", players, seed), func(t *testing.T) {
				gm := glm.New(glm.WithRand(rand.New(rand.NewPCG(seed, seed+1))))

				ids := make([]string, players)
				for i := range ids {
					ids[i] = fmt.Sprintf("p%d", i)
				}

				gm.InitializeGameState(ids)

				characters := map[int32]bool{}
				weapons := map[int32]bool{}
				rooms := map[int32]bool{}
				total := 0

				for _, id := range ids {
					hand := gm.GetPlayerHand(id)
					require.NotNil(t, hand, "player %s has no hand", id)

					size := len(hand.GetCharacters()) + len(hand.GetWeapons()) + len(hand.GetRooms())
					assert.GreaterOrEqual(t, size, dealt/players, "player %s got too few cards", id)
					assert.LessOrEqual(t, size, (dealt+players-1)/players, "player %s got too many cards", id)

					total += size

					for _, c := range hand.GetCharacters() {
						assert.False(t, characters[int32(c)], "character %v dealt twice", c)
						characters[int32(c)] = true
					}

					for _, w := range hand.GetWeapons() {
						assert.False(t, weapons[int32(w)], "weapon %v dealt twice", w)
						weapons[int32(w)] = true
					}

					for _, r := range hand.GetRooms() {
						assert.False(t, rooms[int32(r)], "room %v dealt twice", r)
						rooms[int32(r)] = true
					}
				}

				assert.Equal(t, dealt, total)
				assert.Len(t, characters, numCharacters-1)
				assert.Len(t, weapons, numWeapons-1)
				assert.Len(t, rooms, numRooms-1)
			})
		}
	}
}
