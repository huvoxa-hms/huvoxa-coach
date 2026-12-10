import Anthropic from "@anthropic-ai/sdk";

export type AiRequest = { model: string; system: string; user: string; maxTokens: number; /** Let the model search the web. Used only for resource finding, with themes and no personal data. */ search?: boolean };
export type AiSource = { url: string; title: string };
export type AiResponse = { text: string; tokensIn: number; tokensOut: number; /** Pages the web search actually returned. Anything not in this list is not trusted as a link. */ sources?: AiSource[] };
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
      ...(req.search ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 6 }] } : {}),
    } as Anthropic.MessageCreateParamsNonStreaming);
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const sources: AiSource[] = [];
    for (const b of res.content as unknown as { type: string; content?: unknown }[]) {
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) for (const r of b.content as { url?: string; title?: string }[]) if (r.url) sources.push({ url: r.url, title: r.title ?? r.url });
    }
    return { text, tokensIn: res.usage.input_tokens, tokensOut: res.usage.output_tokens, sources };
  }
}

/** For development and tests. Records what it was sent so tests can check nothing identifying arrives. */
export class MockProvider implements AiProvider {
  readonly name = "mock";
  readonly received: AiRequest[] = [];
  constructor(private reply: string = "{}", private sources: AiSource[] = []) {}
  async complete(req: AiRequest): Promise<AiResponse> {
    this.received.push(req);
    return { text: this.reply, tokensIn: Math.ceil(req.user.length / 4), tokensOut: Math.ceil(this.reply.length / 4), sources: this.sources };
  }
}
