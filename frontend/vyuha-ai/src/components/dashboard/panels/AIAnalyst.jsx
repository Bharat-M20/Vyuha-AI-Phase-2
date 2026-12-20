import { useState } from "react";
import ReactMarkdown from "react-markdown";
import Card from "../../common/Card";
import Badge from "../../common/Badge";
import Button from "../../common/Button";
import { MdSmartToy, MdSend, MdContentCopy, MdCheck } from "react-icons/md";

function AIAnalyst() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "**Vyuha Security Copilot is active.** I am monitoring network telemetry, anomaly detection signals, and authentication traffic. How can I assist with your investigation?",
    },
  ]);

  const [loading, setLoading] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState(null);

  const sendMessage = async (text = message) => {
    const query = text.trim();
    if (!query || loading) return;

    const userMessage = {
      role: "user",
      content: query,
    };

    setMessages((prev) => [...prev, userMessage]);
    setMessage("");
    setLoading(true);

    try {
      const token = sessionStorage.getItem("token");

      const response = await fetch("/api/ai-analyst/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ message: query }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "AI request failed");
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.reply || "Analysis complete.",
        },
      ]);
    } catch (error) {
      console.error("AI Analyst Error:", error);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "**Inference Endpoint Unavailable**\n\nUnable to reach security copilot API. Please verify the backend service is running.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text, index) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const quickQuestions = [
    "What are the latest security threats?",
    "Explain the brute-force defense policy.",
    "What are recommended actions for high severity alerts?",
    "How does the Random Forest model detect anomalies?",
  ];

  return (
    <Card
      title="Security Copilot & Incident Assistant"
      subtitle="Context-aware threat investigation, anomaly correlation, and runbooks"
      icon={MdSmartToy}
      badge={<Badge text="Assistant" color="blue" size="xs" />}
    >
      <div className="flex flex-col h-[480px]">
        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto space-y-3.5 p-2 pr-2">
          {messages.map((msg, index) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={index}
                className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <div className="w-7 h-7 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0 mt-0.5">
                    <MdSmartToy size={16} />
                  </div>
                )}

                <div
                  className={`
                    relative group max-w-[85%] rounded-xl px-4 py-3 text-xs sm:text-sm transition-all
                    ${
                      isUser
                        ? "bg-blue-600 text-white shadow-xs"
                        : "bg-slate-900/60 border border-slate-800 text-slate-200"
                    }
                  `}
                >
                  {!isUser && (
                    <button
                      onClick={() => copyToClipboard(msg.content, index)}
                      className="absolute top-2 right-2 p-1 rounded text-slate-500 hover:text-slate-200 hover:bg-slate-800 opacity-0 group-hover:opacity-100 transition"
                      title="Copy response"
                    >
                      {copiedIndex === index ? (
                        <MdCheck size={14} className="text-emerald-400" />
                      ) : (
                        <MdContentCopy size={13} />
                      )}
                    </button>
                  )}

                  {isUser ? (
                    <p className="leading-relaxed">{msg.content}</p>
                  ) : (
                    <div className="prose prose-invert prose-xs sm:prose-sm max-w-none space-y-2">
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="flex gap-2.5 items-center">
              <div className="w-7 h-7 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
                <MdSmartToy size={15} />
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 text-xs text-slate-400 flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" />
                <span>Analyzing telemetry data...</span>
              </div>
            </div>
          )}
        </div>

        {/* Quick Prompt Suggestions */}
        <div className="flex items-center gap-2 flex-wrap py-2.5 border-t border-slate-800 text-xs">
          <span className="text-[11px] text-slate-400">
            Suggested:
          </span>
          {quickQuestions.map((q) => (
            <button
              key={q}
              onClick={() => sendMessage(q)}
              disabled={loading}
              className="px-2.5 py-1 text-xs rounded-md bg-slate-900/60 border border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Input Bar */}
        <div className="pt-2 border-t border-slate-800 flex items-center gap-2">
          <input
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                sendMessage();
              }
            }}
            placeholder="Ask Copilot about telemetry, threat mitigation runbooks, or anomalies..."
            className="flex-1 bg-slate-900/80 border border-slate-750 rounded-lg px-3.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition"
          />

          <Button
            variant="primary"
            size="md"
            disabled={loading || !message.trim()}
            icon={MdSend}
            onClick={() => sendMessage()}
          >
            Send
          </Button>
        </div>
      </div>
    </Card>
  );
}

export default AIAnalyst;