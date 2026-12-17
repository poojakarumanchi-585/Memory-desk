const sidebar = document.getElementById("sidebar");
const toggle = document.getElementById("sidebarToggle");
const input = document.getElementById("messageInput");
const form = document.getElementById("chatForm");
const chat = document.getElementById("chatMessages");
const welcome = document.getElementById("welcome");
const historyList = document.getElementById("historyList");

let messages = [];
let history = [];


// SIDEBAR OPEN / CLOSE
toggle.addEventListener("click", () => {
    sidebar.classList.toggle("hidden");
});


// NEW CHAT
document.getElementById("newChat").onclick = () => {
    messages = [];
    chat.innerHTML = "";
    welcome.style.display = "block";
    input.value = "";
};


// CHAT RESPONSE
function getResponse(text) {
    const msg = text.toLowerCase();

    if (msg.includes("hello") || msg === "hi") {
        return "Hello! Welcome to MemoryDesk AI. How can I help you?";
    }

    if (msg.includes("refund")) {
        return "Refunds generally take 5-7 business days after approval.";
    }

    if (msg.includes("order") || msg.includes("delivery")) {
        return "You can track your order using your order ID in My Orders.";
    }

    if (msg.includes("payment")) {
        return "Please check your bank statement. If money was deducted, contact support with your transaction reference. Never share your OTP or PIN.";
    }

    if (msg.includes("account")) {
        return "You can manage your account through profile settings.";
    }

    return "Thank you for contacting MemoryDesk AI. Could you explain your issue in more detail?";
}


// DISPLAY MESSAGE
function addMessage(text, sender) {
    const div = document.createElement("div");

    div.className = "message " + sender;
    div.textContent = text;

    chat.appendChild(div);
    welcome.style.display = "none";

    return div;
}


// SEND MESSAGE
form.addEventListener("submit", (e) => {
    e.preventDefault();

    const text = input.value.trim();

    if (!text) return;

    messages.push({sender: "user", text});

    addMessage(text, "user");

    input.value = "";

    const response = getResponse(text);

    setTimeout(() => {
        messages.push({sender: "bot", text: response});
        addMessage(response, "bot");
        saveHistory(text);
    }, 300);
});


// SAVE CHAT HISTORY
function saveHistory(text) {
    history.unshift(text);

    historyList.innerHTML = "";

    history.slice(0, 10).forEach(item => {
        const p = document.createElement("p");
        p.textContent = item;
        historyList.appendChild(p);
    });
}


// SAMPLE CARDS
document.querySelectorAll(".cards button").forEach(button => {
    button.addEventListener("click", () => {
        input.value = button.dataset.prompt;
        form.requestSubmit();
    });
});


// SHARE BUTTON
document.getElementById("shareBtn").addEventListener("click", async () => {
    const transcript = messages.map(m =>
        (m.sender === "user" ? "You: " : "AI: ") + m.text
    ).join("\n\n");

    try {
        if (navigator.share) {
            await navigator.share({
                title: "MemoryDesk AI",
                text: transcript || "Check out MemoryDesk AI"
            });
        } else if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(
                (transcript || "MemoryDesk AI") + "\n" + location.href
            );
            alert("Conversation copied!");
        } else {
            const temp = document.createElement("textarea");
            temp.value = transcript + "\n" + location.href;
            document.body.appendChild(temp);
            temp.select();
            document.execCommand("copy");
            temp.remove();
            alert("Conversation copied!");
        }
    } catch (error) {
        if (error.name !== "AbortError") {
            alert("Unable to share. Please copy the page URL.");
        }
    }
});


// NAVIGATION
document.getElementById("chatNav").onclick = () => {
    welcome.style.display = messages.length ? "none" : "block";
};

document.getElementById("memoryNav").onclick = () => {
    alert("AI Memory feature needs backend integration.");
};

document.getElementById("historyNav").onclick = () => {
    alert("Recent conversations are shown in the sidebar.");
};