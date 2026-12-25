const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
export const Play = () => <Icon d="M7 5l12 7-12 7z" />;
export const Pause = () => <Icon d="M8 5v14M16 5v14" />;
export const Previous = () => <Icon d="M18 6l-8 6 8 6zM6 6v12" />;
export const Next = () => <Icon d="M6 6l8 6-8 6zM18 6v12" />;
export const Close = () => <Icon d="M6 6l12 12M18 6L6 18" />;
export const Menu = () => <Icon d="M4 7h16M4 12h16M4 17h16" />;
export const Sound = ({ on }: { on: boolean }) => <Icon d={on ? "M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 010 7M19 6a9 9 0 010 12" : "M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5"} />;
