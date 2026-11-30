import gsnLogo from "@/public/gsnLogo.png";

export default function Logo({ className = "", isCollapsed = false }) {
  if (isCollapsed) {
    return (
      <div className={`flex w-full items-center justify-center ${className}`}>
        <img
          src={gsnLogo}
          alt="G.S NYAGATARE Logo"
          className="h-9 w-9 object-contain transition-transform duration-300"
        />
      </div>
    );
  }

  return (
    <div className={`flex items-center justify-center gap-2.5 w-full ${className}`}>
      <img
        src={gsnLogo}
        alt="G.S NYAGATARE Logo"
        className="h-11 w-11 shrink-0 object-contain transition-transform duration-300"
      />
      <div className="hidden md:flex flex-col leading-tight text-left">
        <span className="text-sm font-extrabold tracking-tight text-primary">
          G.S NYAGATARE
        </span>
        <span className="text-[10px] font-semibold italic text-secondary">
          Together for a Better Future
        </span>
      </div>
    </div>
  );
}
