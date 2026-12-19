// The village content (villagers, requests, text bank) as the game uses it. In Node it comes from
// src/dorf/load.ts; in the browser from content-browser.ts (import.meta.glob), same parsers.
import type { Block, Request, Villager } from "../dorf/schema.ts";

export type GameContent = {
  readonly settlement: { readonly name: string; readonly description: string } | null;
  readonly villagers: readonly Villager[];
  readonly requests: readonly Request[];
  readonly blocks: readonly Block[];
};

export type { Block, Request, Villager };
