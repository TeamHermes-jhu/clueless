import { EventProducer, MessageType } from './AppEvents';
import type { Envelope } from './gen/envelope/v1/envelope_pb';
import type {
  CharacterSelectChoices,
  CharacterSelectRequest,
} from './gen/glm/v1/character_selection_pb';
import type { PlayerHand } from './gen/glm/v1/glm_pb';
import type {
  Error,
  JoinRequest,
  JoinResponse,
  Message,
  Move,
  Player,
  Session,
  SessionList,
  ViewHandRequest,
  ViewLocationsRequest,
  ViewCharactersRequest,
  StartGame,
  GetSessionInfoRequest,
  GetCharacterForPlayerRequest,
  PlayerCharacter,
  EliminatedMessage,
  GameOver,
  TimeLeftUpdate,
} from './gen/session/v1/session_pb';
import type { EndTurn, TurnIndication } from './gen/session/v1/turn_indication_pb';
import type {
  AccusationRequest,
  AccusationResponse,
  DisproveRequest,
  SuggestionRequest,
  SuggestionResponse,
} from './gen/suggestion/v1/suggestion_pb';

// Maps every server MessageType to the generated protobuf message it carries.
export interface ProtoPayloadMap {
  [MessageType.Envelope]: Envelope;
  [MessageType.Player]: Player;
  [MessageType.Session]: Session;
  [MessageType.SessionList]: SessionList;
  [MessageType.JoinRequest]: JoinRequest;
  [MessageType.JoinResponse]: JoinResponse;
  [MessageType.Move]: Move;
  [MessageType.Message]: Message;
  [MessageType.Error]: Error;
  [MessageType.SuggestionRequest]: SuggestionRequest;
  [MessageType.SuggestionResponse]: SuggestionResponse;
  [MessageType.AccusationRequest]: AccusationRequest;
  [MessageType.AccusationResponse]: AccusationResponse;
  [MessageType.EndTurn]: EndTurn;
  [MessageType.ViewHandRequest]: ViewHandRequest;
  [MessageType.ViewHandResponse]: PlayerHand;
  [MessageType.ViewCharactersRequest]: ViewCharactersRequest;
  [MessageType.ViewLocationsRequest]: ViewLocationsRequest;
  [MessageType.CharacterSelectRequest]: CharacterSelectRequest;
  [MessageType.CharacterSelectChoices]: CharacterSelectChoices;
  [MessageType.DisproveRequest]: DisproveRequest;
  [MessageType.StartGame]: StartGame;
  [MessageType.GetSessionInfoRequest]: GetSessionInfoRequest;
  [MessageType.GetCharacterForPlayerRequest]: GetCharacterForPlayerRequest;
  [MessageType.PlayerCharacter]: PlayerCharacter;
  [MessageType.TurnIndication]: TurnIndication;
<<<<<<< HEAD
  [MessageType.EliminatedMessage]: EliminatedMessage;
  [MessageType.GameOver]: GameOver;
=======
  [MessageType.TimeLeftUpdate]: TimeLeftUpdate;
>>>>>>> 75a7a30 (add the rest of the files and randomly choose card)
}

export type ProtoMessageType = keyof ProtoPayloadMap;

export type ProtoAppEvent = {
  [T in ProtoMessageType]: {
    type: T;
    producer: EventProducer;
    payload: ProtoPayloadMap[T];
  };
}[ProtoMessageType];

type EnvelopeCase = NonNullable<Envelope['payload']['case']>;
type EnvelopeValue<K extends EnvelopeCase> = Extract<Envelope['payload'], { case: K }>['value'];

// For each case in Envelope oneof, map to correct to MessageType
type MessageTypeFor<P> = {
  [T in ProtoMessageType]: [ProtoPayloadMap[T]] extends [P]
    ? [P] extends [ProtoPayloadMap[T]]
      ? T
      : never
    : never;
}[ProtoMessageType];

export const ENVELOPE_MESSAGE_TYPES = {
  move: MessageType.Move,
  msg: MessageType.Message,
  suggest: MessageType.SuggestionRequest,
  accuse: MessageType.AccusationRequest,
  error: MessageType.Error,
  session: MessageType.Session,
  endTurn: MessageType.EndTurn,
  viewHand: MessageType.ViewHandRequest,
  playerHand: MessageType.ViewHandResponse,
  viewLocations: MessageType.ViewLocationsRequest,
  viewCharacters: MessageType.ViewCharactersRequest,
  selectCharacter: MessageType.CharacterSelectRequest,
  characterSelection: MessageType.CharacterSelectChoices,
  suggestionResponse: MessageType.SuggestionResponse,
  accusationResponse: MessageType.AccusationResponse,
  disproveRequest: MessageType.DisproveRequest,
  startGame: MessageType.StartGame,
  getSessionInfoRequest: MessageType.GetSessionInfoRequest,
  getCharacterForPlayerRequest: MessageType.GetCharacterForPlayerRequest,
  playerCharacter: MessageType.PlayerCharacter,
  turnIndication: MessageType.TurnIndication,
<<<<<<< HEAD
  eliminatedMessage: MessageType.EliminatedMessage,
  gameOver: MessageType.GameOver,
=======
  timeLeftUpdate: MessageType.TimeLeftUpdate,
>>>>>>> 75a7a30 (add the rest of the files and randomly choose card)
} as const satisfies { [K in EnvelopeCase]: MessageTypeFor<EnvelopeValue<K>> };

// Converts a received Envelope into its bus event, or null if it has no payload.
export function envelopeToEvent(envelope: Envelope): ProtoAppEvent | null {
  if (envelope.payload.case === undefined) {
    return null;
  }

  return {
    type: ENVELOPE_MESSAGE_TYPES[envelope.payload.case],
    producer: EventProducer.SERVER,
    payload: envelope.payload.value,
  } as ProtoAppEvent;
}
