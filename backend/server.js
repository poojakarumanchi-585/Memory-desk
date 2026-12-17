import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { HindsightClient } from "@vectorize-io/hindsight-client";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

// ENVIRONMENT VARIABLES
const PORT = process.env.PORT || 3000;

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const HINDSIGHT_API_KEY = process.env.HINDSIGHT_API_KEY;
const HINDSIGHT_BASE_URL =
    process.env.HINDSIGHT_BASE_URL || "https://api.hindsight.ai";

const BANK_ID = process.env.HINDSIGHT_BANK_ID || "memorydesk-ai";

// GROQ CONFIGURATION
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-120b";

// HINDSIGHT CLIENT
let hindsightClient;

// INITIALIZE HINDSIGHT
async function initializeHindsight() {
    hindsightClient = new HindsightClient({
        baseUrl: HINDSIGHT_BASE_URL,
        apiKey: HINDSIGHT_API_KEY
    });

    try {
        await hindsightClient.createBank(BANK_ID, {
            name: "MemoryDesk AI",
            mission:
                "Remember useful user information and provide helpful general and customer support assistance."
        });

        console.log("Hindsight memory bank created.");
    } catch (error) {
        // The bank may already exist. Continue and use the same bank ID.
        console.log(
            "Hindsight bank initialization:",
            error.message
        );
    }

    console.log("Hindsight connected.");
}

// SYSTEM PROMPT


const SYSTEM_PROMPT = `
You are MemoryDesk AI, a smart general-purpose AI assistant
with customer support capabilities.

You must understand the user's actual message.

STRICT RULES:
- Never start every response with "Thank you for contacting MemoryDesk AI".
- Never ask the user to explain an issue they have already explained.
- Never give generic customer support replies.
- Identify the exact problem from the user's message.
- Give a direct and relevant response.
- Ask only necessary follow-up questions.
- For general questions, answer normally like ChatGPT.
- Remember relevant information from previous conversations.

CUSTOMER SUPPORT:
If the user reports a billing issue, acknowledge the billing issue.
If the user reports an order issue, acknowledge the order issue.
If the user reports a technical issue, acknowledge the technical issue.
If the user reports an account issue, acknowledge the account issue.
If the user makes a complaint, respond politely and helpfully.

Example:
User: I was charged twice for my subscription.
Assistant: I understand that you were charged twice for one subscription. This sounds like a billing issue. Do you have the transaction details available?

Never claim that a refund or account change was completed unless it actually was.
`;
// HEALTH CHECK
app.get("/", (req, res) => {
    res.json({
        status: "running",
        message: "MemoryDesk AI server is running",
        model: MODEL,
        memory: "Hindsight"
    });
});

// CHAT API
app.post("/api/chat", async (req, res) => {
    try {
        const { message, conversationId, history } = req.body;

        if (!message || typeof message !== "string" || !message.trim()) {
            return res.status(400).json({
                error: "Please enter a message."
            });
        }

        // STEP 1: RECALL PREVIOUS MEMORIES
        let memoryText = "No relevant previous memories found.";

        try {
            const memoryResult = await hindsightClient.recall(
                BANK_ID,
                message,
                {
                    budget: "mid",
                    maxTokens: 1500
                }
            );

            const memories = Array.isArray(memoryResult?.results)
                ? memoryResult.results
                    .map(item => item.text)
                    .filter(Boolean)
                : [];

            if (memories.length > 0) {
                memoryText = memories.join("\n");
            }

            console.log("\nRECALLED MEMORIES:");
            console.log(memoryText);

        } catch (memoryError) {
            console.error(
                "HINDSIGHT RECALL ERROR:",
                memoryError.message
            );
        }

        // STEP 2: PREPARE CHAT MESSAGES
        const messages = [
            {
                role: "system",
                content:
                    SYSTEM_PROMPT +
                    "\n\nRELEVANT PREVIOUS USER MEMORIES:\n" +
                    memoryText
            }
        ];

        // Include recent conversation history if frontend sends it.
        if (Array.isArray(history)) {
            const recentHistory = history.slice(-10);

            for (const item of recentHistory) {
                if (
                    item &&
                    ["user", "assistant"].includes(item.role) &&
                    typeof item.content === "string"
                ) {
                    messages.push({
                        role: item.role,
                        content: item.content
                    });
                }
            }
        }

        messages.push({
            role: "user",
            content: message.trim()
        });

        // STEP 3: GET RESPONSE FROM GROQ
        const groqResponse = await fetch(GROQ_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${GROQ_API_KEY}`
            },
            body: JSON.stringify({
                model: MODEL,
                messages,
                temperature: 0.7,
                max_completion_tokens: 2048
            })
        });

        const groqData = await groqResponse.json();

        if (!groqResponse.ok) {
            console.error("GROQ ERROR:", groqData);

            return res.status(groqResponse.status).json({
                error:
                    groqData?.error?.message ||
                    "Groq could not generate a response."
            });
        }

        const reply =
            groqData?.choices?.[0]?.message?.content;

        if (!reply) {
            throw new Error("Groq returned an empty response.");
        }

        // STEP 4: SAVE CONVERSATION TO HINDSIGHT
        let retainResult = null;

        try {
            retainResult = await hindsightClient.retain(
                BANK_ID,
                `User shared the following information:
${message}

Assistant response:
${reply}`,
                {
                    context: "MemoryDesk AI user conversation",
                    async: false
                }
            );

            console.log("\nHINDSIGHT RETAIN RESULT:");
            console.log(retainResult);

        } catch (retainError) {
            console.error(
                "HINDSIGHT RETAIN ERROR:",
                retainError.message
            );
        }

        // STEP 5: SEND RESPONSE TO FRONTEND
        return res.json({
            reply,
            conversationId: conversationId || null,
            model: MODEL,
            memory: {
                recalled: memoryText !== "No relevant previous memories found.",
                retained: Boolean(retainResult)
            }
        });

    } catch (error) {
        console.error("CHAT API ERROR:", error);

        return res.status(500).json({
            error: "Something went wrong. Please try again."
        });
    }
});
// HUMAN SUPPORT TICKET SYSTEM

import { randomUUID } from "node:crypto";

const supportTickets = [];

app.post("/api/support/tickets", (req, res) => {
    const { name, email, issue } = req.body;

    if (!name || !email || !issue) {
        return res.status(400).json({
            error: "Name, email and issue are required."
        });
    }

    const ticket = {
        id: randomUUID(),
        name,
        email,
        issue,
        status: "Open",
        createdAt: new Date().toISOString()
    };

    supportTickets.push(ticket);

    return res.status(201).json({
        message: "Support ticket created successfully.",
        ticket
    });
});

app.get("/api/support/tickets/:id", (req, res) => {
    const ticket = supportTickets.find(
        item => item.id === req.params.id
    );

    if (!ticket) {
        return res.status(404).json({
            error: "Ticket not found."
        });
    }

    return res.json(ticket);
});

// START SERVER
async function startServer() {
    if (!GROQ_API_KEY) {
        console.error("GROQ_API_KEY is missing in .env");
        process.exit(1);
    }

    if (!HINDSIGHT_API_KEY) {
        console.error("HINDSIGHT_API_KEY is missing in .env");
        process.exit(1);
    }

    try {
        await initializeHindsight();

        app.listen(PORT, () => {
            console.log("--------------------------------");
            console.log("MemoryDesk AI server started");
            console.log(`Server: http://localhost:${PORT}`);
            console.log(`Model: ${MODEL}`);
            console.log(`Memory bank: ${BANK_ID}`);
            console.log("--------------------------------");
        });

    } catch (error) {
        console.error("SERVER START ERROR:", error);
        process.exit(1);
    }
}

startServer();