
const { GoogleGenerativeAI } = require("@google/generative-ai");

async function test() {
    const apiKey = process.env.GEMINI_API_KEY || ""; // Key from .env.local
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

    console.log("Testing single message...");
    try {
        const result = await model.generateContent("Hello");
        console.log("Single message result:", result.response.text());
    } catch (e) {
        console.error("Single message failed:", e.message);
    }

    console.log("\nTesting chat with history starts with model...");
    try {
        const history = [
            { role: "model", parts: [{ text: "Hello, I am your advisor." }] }
        ];

        // Applying the fix logic
        if (history.length > 0 && history[0].role === "model") {
            history.unshift({ role: "user", parts: [{ text: "Hello" }] });
        }

        const chat = model.startChat({ history });
        const result = await chat.sendMessage("Give me some tips.");
        console.log("Chat result:", result.response.text());
    } catch (e) {
        console.error("Chat failed:", e.message);
    }
}

test();
