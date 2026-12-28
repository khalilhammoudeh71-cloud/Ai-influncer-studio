import React, { useState } from "react";
import { ArrowRight, Check, CircleAlert, Instagram, Plus, RefreshCw, Youtube } from "lucide-react";

type Account = { id: string; name: string; avatar?: string; platform: string; reconnect?: boolean };
type Status = {
  accounts: Account[];
  google: boolean;
  direct: Record<string, boolean>;
  ayrshare: boolean;
  tiktokPrivateOnly: boolean;
  accountLookupFailed?: boolean;
};

const options = [
  { id: "youtube", label: "YouTube", help: "Choose your Google account and channel. Studio requests channel management access to upload videos and update branding you approve." },
  { id: "tiktok", label: "TikTok", help: "Allow profile access and video posting. You choose the visibility of each scheduled video." },
  { id: "instagram", label: "Instagram", help: "Sign in with a professional account and allow Studio to read your profile and publish Reels." },
];

function Identity({ account }: { account: Account }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="as-person">
      {account.avatar?.startsWith("https://") && !failed
        ? <img src={account.avatar} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
        : <span aria-hidden="true">{account.name.slice(0, 1).toUpperCase()}</span>}
      <strong>{account.name}</strong>
      {account.reconnect
        ? <small className="as-warn"><CircleAlert size={14}/>Reconnect</small>
        : <small><Check size={15}/>Connected</small>}
    </div>
  );
}

export function AccountSetup({ data, connect, refresh, next, manage, busy, message, error }: {
  data?: Status;
  connect: (id: string, google: boolean) => void;
  refresh: () => void;
  next: () => void;
  manage: (id: string) => void;
  busy: boolean;
  message: string;
  error: string;
}) {
  const linked = data?.accounts.some(a => !a.reconnect);
  return (
    <div className="account-setup">
      <p>Connect one or more accounts. You’ll review each video before scheduling it.</p>
      <div className="as-list">
        {options.map(({id, label, help}) => {
          const accounts = data?.accounts.filter(a => a.platform === id) || [];
          const google = id === "youtube" && !!data?.google;
          const enabled = google || data?.direct?.[id] || data?.ayrshare;
          const limited = id === "tiktok" && data?.direct?.tiktok && data.tiktokPrivateOnly;
          const reconnect = accounts.some(a => a.reconnect);
          const action = reconnect ? "Reconnect" : accounts.length ? "Add another" : "Connect";
          return (
            <section key={id} className="as-row" aria-label={label}>
              <div className="as-head">
                <span className={"as-logo as-"+id} aria-hidden="true">
                  {id === "youtube" ? <Youtube size={25}/> : id === "instagram" ? <Instagram size={23}/> :
                    <svg viewBox="0 0 24 24" width="23" height="23" fill="currentColor"><path d="M14 2h3a5 5 0 0 0 5 5v4a9 9 0 0 1-5-1.5V16a7 7 0 1 1-7-7v4a3 3 0 1 0 3 3V2z"/></svg>}
                </span>
                <h2>{label}</h2>
                {!data ? <small>{error ? "Unavailable" : "Checking…"}</small> : !enabled ?
                  <small>Coming soon</small> :
                  <button type="button" className="as-connect" disabled={busy}
                    aria-label={action+" "+label} data-channel={"link-"+id}
                    onClick={() => connect(id, google)}>
                    {accounts.length && !reconnect ? <Plus size={16}/> : null}{action}
                  </button>}
              </div>
              {accounts.map(a => <Identity key={a.id} account={a}/>)}
              {limited && <p className="as-limit">Test accounts only · Private videos</p>}
              {data && !enabled && <p>You can still plan videos for {label}.</p>}
              {enabled && <details>
                <summary>How to connect {label}</summary>
                <p>{help} Sign in on the platform’s own page. Never send your password to Super Agent.</p>
                {id === "youtube" && <p>No channel yet? <a data-channel="create" href="https://www.youtube.com/channel_switcher" target="_blank" rel="noreferrer">Create one on YouTube ↗</a> and return here to connect.</p>}
              </details>}
              {accounts.length > 0 && <button type="button" className="as-text" onClick={() => manage(id)}>Manage {label} accounts</button>}
            </section>
          );
        })}
      </div>
      {data?.accounts.some(a => a.reconnect) && <p role="status">An account needs attention. Refresh to check again or reconnect before scheduling.</p>}
      {message && <p role="status">{message}</p>}
      {message.toLowerCase().includes("create a channel") &&
        <a href="https://www.youtube.com/channel_switcher" target="_blank" rel="noreferrer" className="as-text">Create a channel on YouTube ↗</a>}
      {error && <p role="alert">{error}</p>}
      <div className="as-footer">
        <button type="button" className="as-next" onClick={next}>{linked ? "Continue to idea" : "Start with an idea"} <ArrowRight size={18}/></button>
        {!linked && <button type="button" className="as-text" onClick={next}>Skip for now</button>}
        <button type="button" className="as-text" onClick={refresh} disabled={busy}><RefreshCw size={14}/>Refresh</button>
      </div>
    </div>
  );
}
