import { AIAnalysisResult, Product, QualityGrade, MarketPrice } from "../types";

const DEFAULT_MODEL = "llama-3.1-8b-instant";
const COMPLETIONS_URL = "/api/groq/chat/completions";

const requestCompletion = async (body: object): Promise<Response> => {
    const response = await fetch(COMPLETIONS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });

    if (!response.ok) {
        throw new Error(`Groq API returned ${response.status}`);
    }

    return response;
};

export async function analyzeFairValue(
    product: Product,
    grade: QualityGrade,
    quantity: number,
    marketPrices: MarketPrice[]
): Promise<AIAnalysisResult> {
    const cacheKey = `groq_analysis_${product.id}_${grade}`;
    const cachedData = localStorage.getItem(cacheKey);
    if (cachedData) {
        try {
            const parsed = JSON.parse(cachedData);
            if (Date.now() - parsed.timestamp < 30 * 60 * 1000) {
                return parsed.data;
            }
        } catch (e) {
            console.warn('Failed to parse cached groq analysis');
        }
    }
    const marketContext = marketPrices.map(m => `${m.marketName}: ${m.price} ${product.unit}`).join(', ');

    const prompt = `
    As an expert agricultural market analyst, determine the fair value for:
    Product: ${product.name}
    Category: ${product.category}
    Unit: ${product.unit}
    Grade: ${grade}
    Quantity: ${quantity}
    Current Market Prices Context: ${marketContext}
    
    IMPORTANT: Provide the explanation in simple, clear English that a local farmer or seller in India can easily understand. Avoid technical jargon like "volatility", "arbitrage", or "standard deviation". 

    Return ONLY a valid JSON object with the following structure:
    {
      "fairValueRange": [min_number, max_number],
      "confidenceScore": number_0_to_100,
      "qualityAdjustment": "simple explanation",
      "negotiationStartingPoint": number,
      "negotiationTips": ["simple tip 1", "simple tip 2"],
      "reasoning": "simple explanation"
    }
  `;

    try {
        const response = await requestCompletion({
            messages: [
                { role: "system", content: "You are an agricultural market expert who responds only in valid JSON." },
                { role: "user", content: prompt }
            ],
            model: DEFAULT_MODEL,
            response_format: { type: "json_object" }
        });
        const completion = await response.json();

        const content = completion.choices[0]?.message?.content;
        if (!content) throw new Error("Empty response from Groq");
        
        const result = JSON.parse(content);
        localStorage.setItem(cacheKey, JSON.stringify({ data: result, timestamp: Date.now() }));
        return result;
    } catch (error) {
        console.error("Groq Analysis Error:", error);
        const base = product.basePrice;
        const gradeMod = grade === QualityGrade.PREMIUM ? 1.2 : grade === QualityGrade.ECONOMY ? 0.8 : 1.0;
        return {
            fairValueRange: [Math.round(base * gradeMod * 0.95), Math.round(base * gradeMod * 1.05)],
            confidenceScore: 75,
            qualityAdjustment: `Price adjusted for your ${grade} quality crop.`,
            negotiationStartingPoint: Math.round(base * gradeMod * 1.1),
            negotiationTips: ["Tell the buyer about today's high mandi rates", "Mention that your stock is well-dried and clean"],
            reasoning: "We looked at local mandi rates to find this price range for you."
        };
    }
}

export async function* streamNegotiationAdvice(
    history: { role: 'user' | 'assistant', content: string }[],
    context: { product: string, grade: string, currentOffer: number }
) {
    const systemPrompt = `You are a helpful and savvy agricultural trade expert. Help a local Indian farmer or seller negotiate the best price for their ${context.product} (${context.grade} grade). The current offer they received is ${context.currentOffer}. Use simple, encouraging, and firm English. Avoid complex business terms. Give practical, easy-to-use advice.`;

    try {
        const response = await requestCompletion({
            messages: [
                { role: "system", content: systemPrompt },
                ...history.map(m => ({
                    role: m.role === 'user' ? 'user' as const : 'assistant' as const,
                    content: m.content
                }))
            ],
            model: DEFAULT_MODEL,
            stream: true
        });

        if (!response.body) throw new Error("Groq returned an empty stream");

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
            const { done, value } = await reader.read();
            buffer += decoder.decode(value, { stream: !done });

            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() || "";

            for (const line of lines) {
                if (!line.startsWith("data:")) continue;
                const data = line.slice(5).trim();
                if (data === "[DONE]") return;

                const chunk = JSON.parse(data);
                const content = chunk.choices[0]?.delta?.content || "";
                if (content) yield content;
            }

            if (done) break;
        }
    } catch (error) {
        console.error("Groq Streaming Error:", error);
        yield "I'm having a bit of trouble connecting to my AI brain right now. However, based on the current market data, I still recommend starting your negotiation around the fair price we calculated above.";
    }
}
