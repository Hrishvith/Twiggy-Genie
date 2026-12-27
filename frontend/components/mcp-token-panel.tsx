"use client";
/**
 * "Use Twiggy from Claude or Cursor": mints a personal MCP token (POST /api/me/mcp-token) and
 * shows it once, then the easiest way to connect each app:
 *   - Claude: add a custom connector (Settings → Connectors): two values to paste, with copy
 *     buttons. The older config-file way stays under "Other ways".
 *   - Cursor: an "Add to Cursor" button (Cursor's install link, token filled in). The mcp.json
 *     config stays under "Other ways".
 * The server keeps only the token's hash, so it cannot be shown again after leaving the page.
 * The config snippets match docs/CONNECT.md.
 */
import { Check, Copy, KeyRound, MousePointerClick, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/ui/api-client";
import {
  authHeaderValue,
  type Client,
  clientConfig,
  cursorInstallLink,
  MCP_URL,
} from "@/lib/ui/mcp-config";
import { cn } from "@/lib/utils";

/** The fallback steps, for pasting a config file by hand. */
const FILE_STEPS: Record<Client, string[]> = {
  claude: [
    "Open Claude Desktop, then Settings → Developer → Edit Config.",
    "Paste the config below into claude_desktop_config.json and save.",
    "Quit Claude Desktop fully (tray icon → Quit) and open it again.",
  ],
  cursor: [
    "Create .cursor/mcp.json in a project (or ~/.cursor/mcp.json for all projects).",
    "Paste the config below and save.",
    "Open Cursor Settings → MCP and check that twiggy is enabled.",
  ],
};

export function McpTokenPanel() {
  const [token, setToken] = useState("");
  const [client, setClient] = useState<Client>("claude");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    setBusy(true);
    setError("");
    try {
      setToken((await api<{ token: string }>("/me/mcp-token", { method: "POST" })).token);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="mcp-heading"
      className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-card"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
          <KeyRound className="size-5" aria-hidden />
        </span>
        <div>
          <h2 id="mcp-heading" className="text-xl">
            Use Twiggy from Claude or Cursor
          </h2>
          <p className="text-muted-foreground">
            A token lets an AI assistant search, fill your cart and order for you, with the same
            safety rules as Genie. It cannot change your profile or address.
          </p>
        </div>
      </div>

      {!token ? (
        <>
          {error && (
            <p role="alert" className="rounded-md bg-danger-surface px-3 py-2 text-destructive">
              {error}
            </p>
          )}
          <Button className="w-fit" onClick={create} disabled={busy}>
            {busy ? "Creating…" : "Create a token"}
          </Button>
        </>
      ) : (
        <>
          <p
            role="status"
            className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-surface p-3 text-sm text-warning"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <strong>Shown once.</strong> Copy it now: we keep only a fingerprint and cannot show
              it again. Anyone with it can order food as you, so keep it private.
            </span>
          </p>
          <div className="flex items-center gap-2">
            <code
              aria-label="Your MCP token"
              className="min-w-0 flex-1 truncate rounded-md bg-muted px-3 py-2.5 font-mono text-sm select-all"
            >
              {token}
            </code>
            <CopyButton text={token} label="Copy token" />
          </div>

          <div className="flex flex-col gap-3">
            <div role="tablist" aria-label="Choose your app" className="flex gap-2">
              {(["claude", "cursor"] as const).map((c) => (
                <button
                  key={c}
                  role="tab"
                  type="button"
                  aria-selected={client === c}
                  onClick={() => setClient(c)}
                  className={cn(
                    "touch-target rounded-full border px-4 py-2 text-sm font-semibold transition-colors",
                    client === c
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-card hover:border-primary",
                  )}
                >
                  {c === "claude" ? "Claude" : "Cursor"}
                </button>
              ))}
            </div>
            <div role="tabpanel" className="flex flex-col gap-4">
              {client === "claude" ? (
                <>
                  <ol className="flex list-decimal flex-col gap-1 pl-5">
                    <li>
                      In Claude (the desktop app or claude.ai), open{" "}
                      <strong>Settings → Connectors → Add custom connector</strong>.
                    </li>
                    <li>
                      Name it <strong>Twiggy</strong> and paste the server URL.
                    </li>
                    <li>
                      Under <strong>Request headers</strong>, add the header below, then click{" "}
                      <strong>Add</strong>.
                    </li>
                    <li>In a chat, turn Twiggy on in the tools menu and ask for food.</li>
                  </ol>
                  <CopyField label="Server URL" value={MCP_URL} />
                  <CopyField label="Header name" value="Authorization" />
                  <CopyField label="Header value" value={authHeaderValue(token)} />
                </>
              ) : (
                <>
                  <a
                    href={cursorInstallLink(token)}
                    className="touch-target inline-flex w-fit items-center gap-2 rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground hover:bg-primary/90"
                  >
                    <MousePointerClick className="size-4" aria-hidden />
                    Add to Cursor
                  </a>
                  <p className="text-sm text-muted-foreground">
                    Opens Cursor with Twiggy and your token filled in; click Install there. Needs
                    Cursor installed on this computer.
                  </p>
                </>
              )}
              <details className="rounded-md border p-3">
                <summary className="cursor-pointer font-semibold">
                  {client === "claude"
                    ? "Other ways: Claude Desktop config file"
                    : "Other ways: paste the config into mcp.json"}
                </summary>
                <div className="mt-3 flex flex-col gap-3">
                  <ol className="flex list-decimal flex-col gap-1 pl-5">
                    {FILE_STEPS[client].map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <div className="relative">
                    <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 pr-14 font-mono text-xs leading-relaxed">
                      {clientConfig(client, token)}
                    </pre>
                    <div className="absolute top-2 right-2">
                      <CopyButton text={clientConfig(client, token)} label="Copy config" />
                    </div>
                  </div>
                  {client === "claude" && (
                    <p className="text-sm text-muted-foreground">
                      Needs Node.js installed: Claude Desktop starts mcp-remote, which connects to
                      Twiggy over HTTP.
                    </p>
                  )}
                </div>
              </details>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

/** A labelled, selectable value with its own Copy button. */
function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-semibold">{label}</span>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md bg-muted px-3 py-2.5 font-mono text-sm select-all">
          {value}
        </code>
        <CopyButton text={value} label={`Copy ${label.toLowerCase()}`} />
      </div>
    </div>
  );
}

/**
 * Copies text and says "Copied" for two seconds (announced to screen readers). If the browser
 * blocks the clipboard, it says to press Ctrl+C instead (the text is selectable).
 */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState<"" | "yes" | "blocked">("");
  return (
    <Button
      variant="outline"
      size="icon"
      aria-label={copied === "yes" ? "Copied" : label}
      title={
        copied === "blocked" ? "Copy is blocked here: select the text and press Ctrl+C" : label
      }
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied("yes");
        } catch {
          setCopied("blocked");
        }
        setTimeout(() => setCopied(""), 3000);
      }}
    >
      {copied === "yes" ? <Check className="text-success" /> : <Copy />}
      <span className="sr-only" aria-live="polite">
        {copied === "yes" ? "Copied" : ""}
        {copied === "blocked" ? "Copy is blocked here. Select the text and press Ctrl+C." : ""}
      </span>
    </Button>
  );
}
