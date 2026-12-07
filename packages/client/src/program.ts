import { AnchorProvider, Program } from "./anchor.js";
import idl from "./idl/thesis_desk.json" with { type: "json" };
import type { ThesisDesk } from "./idl/thesis_desk_types.js";

export type { ThesisDesk };
export const IDL = idl as ThesisDesk;
export const getProgram = (provider: AnchorProvider): Program<ThesisDesk> => new Program<ThesisDesk>(IDL, provider);
