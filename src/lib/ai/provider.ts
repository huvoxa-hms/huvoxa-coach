import Anthropic from "@anthropic-ai/sdk";

export type AiRequest = { model: string; system: string; user: string; maxTokens: number };
export type AiResponse = { text: string; tokensIn: number; tokensOut: number };
export interface AiProvider {
  readonly name: string;
  complete(req: AiRequest): Promise<AiResponse>;
}

export class AnthropicProvider implements AiProvider {
  readonly name = "anthropic";
  private client: Anthropic;
  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey });
  }
  async complete(req: AiRequest): Promise<AiResponse> {
    const res = await this.client.messages.create({
      model: req.model,
      max_tokens: req.maxTokens,
      system: req.system,
      messages: [{ role: "user", content: req.user }],
    });
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    return { text, tokensIn: res.usage.input_tokens, tokensOut: res.usage.output_tokens };
  }
}

/** For development and tests. Records what it was sent so tests can check nothing identifying arrives. */
export class MockProvider implements AiProvider {
  readonly name = "mock";
  readonly received: AiRequest[] = [];
  constructor(private reply: string = "{}") {}
  async complete(req: AiRequest): Promise<AiResponse> {
    this.received.push(req);
    return { text: this.reply, tokensIn: Math.ceil(req.user.length / 4), tokensOut: Math.ceil(this.reply.length / 4) };
  }
}
