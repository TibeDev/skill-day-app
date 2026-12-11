export type ChatRole = "system" | "user" | "assistant";

export type ChatMessage = {
  role: ChatRole;
  content: string;
};

export interface AiProvider {
  complete(messages: ChatMessage[]): Promise<string>;
}

export type Difficulty = "easy" | "medium" | "hard";
export type TaskKind = "project" | "exam" | "quick";
