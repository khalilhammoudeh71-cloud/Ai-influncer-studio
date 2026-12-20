import React from 'react';

export const WalletCalls=React.createContext<{replyCredits:number|null}|null>(null);
export function CallPrice(){
  const plan=React.useContext(WalletCalls);
  if(!plan)return null;
  return <span className="text-xs text-zinc-300">{plan.replyCredits
    ? 'Studio · '+plan.replyCredits+' credits per AI reply. Speech, greetings and transcription cost extra.'
    : 'Calls are unavailable until pricing is configured.'}</span>;
}
