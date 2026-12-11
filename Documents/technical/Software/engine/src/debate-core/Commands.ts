import { z } from "zod";
import {
	addConfidenceClaimCommandSchema,
	addRelevanceClaimCommandSchema,
	deleteClaimCommandSchema,
	updateClaimCommandSchema,
} from "./claimCommandSchemas.ts";
import {
	connectClaimWithConfidenceCommandSchema,
	connectClaimWithRelevanceCommandSchema,
	disconnectConfidenceCommandSchema,
	disconnectRelevanceCommandSchema,
	updateConnectorCommandSchema,
} from "./connectorCommandSchemas.ts";
import {
	createDebateCommandSchema,
	debateMetadataPatchSchema,
	updateDebateCommandSchema,
} from "./debateCommandSchemas.ts";

export const debateCommandSchema = z.discriminatedUnion("type", [
	createDebateCommandSchema,
	updateDebateCommandSchema,
	addConfidenceClaimCommandSchema,
	addRelevanceClaimCommandSchema,
	updateClaimCommandSchema,
	deleteClaimCommandSchema,
	connectClaimWithConfidenceCommandSchema,
	connectClaimWithRelevanceCommandSchema,
	disconnectConfidenceCommandSchema,
	disconnectRelevanceCommandSchema,
	updateConnectorCommandSchema,
]);

export type DebateMetadataPatch = z.infer<typeof debateMetadataPatchSchema>;
export type CreateDebateCommand = z.infer<typeof createDebateCommandSchema>;
export type UpdateDebateCommand = z.infer<typeof updateDebateCommandSchema>;
export type AddConfidenceClaimCommand = z.infer<typeof addConfidenceClaimCommandSchema>;
export type AddRelevanceClaimCommand = z.infer<typeof addRelevanceClaimCommandSchema>;
export type AddClaimCommand = AddConfidenceClaimCommand | AddRelevanceClaimCommand;
export type UpdateClaimCommand = z.infer<typeof updateClaimCommandSchema>;
export type DeleteClaimCommand = z.infer<typeof deleteClaimCommandSchema>;
export type ConnectClaimWithConfidenceCommand = z.infer<typeof connectClaimWithConfidenceCommandSchema>;
export type ConnectClaimWithRelevanceCommand = z.infer<typeof connectClaimWithRelevanceCommandSchema>;
export type ConnectClaimCommand = ConnectClaimWithConfidenceCommand | ConnectClaimWithRelevanceCommand;
export type DisconnectConfidenceCommand = z.infer<typeof disconnectConfidenceCommandSchema>;
export type DisconnectRelevanceCommand = z.infer<typeof disconnectRelevanceCommandSchema>;
export type DisconnectConnectionCommand = DisconnectConfidenceCommand | DisconnectRelevanceCommand;
export type UpdateConnectorCommand = z.infer<typeof updateConnectorCommandSchema>;
export type DebateCommand = z.infer<typeof debateCommandSchema>;
