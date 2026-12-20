import { useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  MdSend,
  MdPerson,
  MdContentCopy,
  MdCheck,
  MdAutoAwesome,
  MdSmartToy,
} from "react-icons/md";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";
import SectionHeader from "../../components/common/SectionHeader";
import Badge from "../../components/common/Badge";
import Button from "../../components/common/Button";

function AIAnalystPage() {
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text:
        "**Vyuha Security Copilot is online.**\n\nI am connected to the live telemetry stream, CICIDS2017 classification models, and automated response engine. Ask me to analyze an ongoing threat, explain anomaly signals, or suggest incident mitigation steps.",
    },
  ]);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState(null);

  const sendMessage = async (textToSend = input) => {
    const question = textToSend.trim();
    if (!question || loading) return;

    setMessages((prev) => [
      ...prev,
      {
        role: "user",
        text: question,
      },
    ]);

    setInput("");
    setLoading(true);

    try {
      const token = sessionStorage.getItem("token");

      const response = await fetch("/api/ai-analyst/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ message: question }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "AI request failed");
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.reply || "Analysis complete.",
        },
      ]);
    } catch (error) {
      console.error("AI Analyst Error:", error);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text:
            "**Inference Endpoint Unavailable**\n\nUnable to communicate with the security copilot API. Please verify the backend service is running.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const copyToClipboard = (text, index) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const suggestions = [
    "What are the latest detected security threats?",
    "Explain the brute-force mitigation and lockout mechanism.",
    "What containment actions should be taken for high-severity port scans?",
    "How does the Random Forest & Isolation Forest engine detect anomalies?",
  ];

  return (
    <CommandCenterLayout>
      <div className="flex flex-col h-[calc(100vh-7.5rem)] space-y-4">
        {/* Page Header */}
        <SectionHeader
          tag="Investigation"
          title="Security Copilot & AI Analyst"
          subtitle="Contextual threat investigation, telemetry correlation, and incident mitigation advisory."
          actions={
            <Badge
              text="Engine Online"
              color="blue"
              size="xs"
            />
          }
        />

        {/* Chat Window Container */}
        <div className="flex-1 min-h-0 flex flex-col bg-[#111625] rounded-xl border border-slate-800 overflow-hidden shadow-sm">
          {/* Messages Scroll Area */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
            {messages.map((message, index) => {
              const isUser = message.role === "user";

              return (
                <div
                  key={index}
                  className={`flex gap-3 ${
                    isUser ? "justify-end" : "justify-start"
                  }`}
                >
                  {!isUser && (
                    <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0 mt-0.5">
                      <MdSmartToy size={17} />
                    </div>
                  )}

                  <div
                    className={`
                      relative group max-w-3xl rounded-xl px-4 py-3 text-xs sm:text-sm transition-all
                      ${
                        isUser
                          ? "bg-blue-600 text-white shadow-xs"
                          : "bg-slate-900/60 border border-slate-800 text-slate-200"
                      }
                    `}
                  >
                    {!isUser && (
                      <button
                        onClick={() => copyToClipboard(message.text, index)}
                        className="absolute top-2.5 right-2.5 p-1 rounded-md text-slate-500 hover:text-slate-200 hover:bg-slate-800 opacity-0 group-hover:opacity-100 transition"
                        title="Copy text"
                      >
                        {copiedIndex === index ? (
                          <MdCheck size={14} className="text-emerald-400" />
                        ) : (
                          <MdContentCopy size={14} />
                        )}
                      </button>
                    )}

                    {isUser ? (
                      <p className="leading-relaxed">{message.text}</p>
                    ) : (
                      <div className="prose prose-invert prose-xs sm:prose-sm max-w-none space-y-2 font-sans">
                        <ReactMarkdown
                          components={{
                            h1: ({ children }) => (
                              <h1 className="text-base font-bold text-slate-100 mt-2 mb-1">
                                {children}
                              </h1>
                            ),
                            h2: ({ children }) => (
                              <h2 className="text-sm font-semibold text-blue-400 mt-2.5 mb-1">
                                {children}
                              </h2>
                            ),
                            h3: ({ children }) => (
                              <h3 className="text-xs font-semibold text-slate-300 mt-2 mb-0.5">
                                {children}
                              </h3>
                            ),
                            p: ({ children }) => (
                              <p className="leading-relaxed text-slate-300 my-1">
                                {children}
                              </p>
                            ),
                            strong: ({ children }) => (
                              <strong className="font-semibold text-slate-100">
                                {children}
                              </strong>
                            ),
                            ul: ({ children }) => (
                              <ul className="list-disc ml-5 space-y-0.5 my-1.5 text-slate-300">
                                {children}
                              </ul>
                            ),
                            ol: ({ children }) => (
                              <ol className="list-decimal ml-5 space-y-0.5 my-1.5 text-slate-300">
                                {children}
                              </ol>
                            ),
                            code: ({ inline, children }) =>
                              inline ? (
                                <code className="bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-mono text-slate-300 border border-slate-700">
                                  {children}
                                </code>
                              ) : (
                                <pre className="bg-[#0b0f19] p-3 rounded-lg border border-slate-800 overflow-x-auto my-2 text-xs font-mono text-slate-300">
                                  <code>{children}</code>
                                </pre>
                              ),
                            blockquote: ({ children }) => (
                              <blockquote className="border-l-2 border-blue-500 pl-3 italic text-slate-400 my-1.5">
                                {children}
                              </blockquote>
                            ),
                          }}
                        >
                          {message.text}
                        </ReactMarkdown>
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0 mt-0.5">
                      <MdPerson size={17} />
                    </div>
                  )}
                </div>
              );
            })}

            {loading && (
              <div className="flex gap-3 items-center">
                <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
                  <MdSmartToy size={16} />
                </div>
                <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 text-xs text-slate-400 flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" />
                  <span>Analyzing threat telemetry data...</span>
                </div>
              </div>
            )}
          </div>

          {/* Quick Suggestions Carousel */}
          <div className="px-4 py-2 border-t border-slate-800 bg-slate-900/40 flex items-center gap-2 overflow-x-auto shrink-0">
            <span className="text-[11px] text-slate-400 shrink-0 flex items-center gap-1">
              <MdAutoAwesome className="text-blue-400" size={13} />
              Suggested:
            </span>
            {suggestions.map((s) => (
              <button
                key={s}
                onClick={() => sendMessage(s)}
                disabled={loading}
                className="whitespace-nowrap px-2.5 py-1 rounded-md bg-slate-900 border border-slate-800 text-xs text-slate-300 hover:border-slate-700 hover:bg-slate-850 transition shrink-0 cursor-pointer disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>

          {/* Prompt Input Box */}
          <div className="p-3.5 border-t border-slate-800 bg-[#0e1322] shrink-0">
            <div className="flex gap-2.5 items-center">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                disabled={loading}
                placeholder="Ask Copilot about threat signatures, anomaly models, or incident response..."
                className="flex-1 bg-slate-900/80 border border-slate-755 rounded-lg px-3.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 resize-none transition"
              />

              <Button
                variant="primary"
                size="md"
                disabled={loading || !input.trim()}
                icon={MdSend}
                onClick={() => sendMessage()}
              >
                Send
              </Button>
            </div>

            <p className="mt-1.5 text-[11px] text-slate-400">
              Security note: Verify AI recommendations before applying policy containment rules to production systems.
            </p>
          </div>
        </div>
      </div>
    </CommandCenterLayout>
  );
}

export default AIAnalystPage;