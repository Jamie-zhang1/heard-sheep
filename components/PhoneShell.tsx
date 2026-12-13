import { BottomNav } from "./BottomNav";

type PhoneShellProps = {
  active?: "home" | "tasks" | "history" | "me";
  children: React.ReactNode;
  hideNav?: boolean;
  dark?: boolean;
};

export function PhoneShell({ active="home", children, hideNav }: PhoneShellProps) {
  return (
    <div className="workspace">
      <div className="screen">{children}</div>
      {!hideNav && <BottomNav active={active} />}
    </div>
  );
}
