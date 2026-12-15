import Link from "next/link";
import { VIDEO_PRODUCT_FOCUS } from "@/lib/product-focus";

type SidebarProps = {
  active: string;
  onNavigate: (item: string) => void;
};

const tools = [
  { id: "Video Studio", label: "Video" },
  { id: "Creative Studio", label: "Image" },
  { id: "Content Drafts", label: "Script" },
  { id: "Design Studio", label: "Design" },
];

const assets = [
  { id: "Projects", label: "Director Projects" },
  { id: "Overview", label: "Home" },
];

const inspire = [
  { id: "Video Studio", label: "Templates", hint: "open-templates" },
];

const more = [
  "Content Calendar",
  "Social Publishing",
  "Industry Manager",
  "Lead Integration",
  "Analytics",
];

const visibleTools = VIDEO_PRODUCT_FOCUS
  ? tools.filter((item) => item.id === "Video Studio")
  : tools;

export default function Sidebar({ active, onNavigate }: SidebarProps) {
  return (
    <aside className="oa-rail" aria-label="Studio navigation">
      <div className="oa-brand">
        <div className="oa-brand-mark" aria-hidden>U</div>
        <div>
          <div className="oa-brand-title">Universal AI</div>
          <div className="oa-brand-sub">{VIDEO_PRODUCT_FOCUS ? "Video studio" : "Creative studio"}</div>
        </div>
      </div>

      <p className="oa-rail-label">Tools</p>
      <div className="oa-tool-grid" role="group" aria-label="Create tools">
        {visibleTools.map((item) => (
          <button
            key={item.id}
            type="button"
            className="oa-tool-btn"
            data-active={active === item.id ? "true" : "false"}
            onClick={() => onNavigate(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {!VIDEO_PRODUCT_FOCUS ? (
        <>
          <p className="oa-rail-label">Assets</p>
          {assets.map((item) => (
            <button
              key={item.label}
              type="button"
              className="oa-nav-btn"
              aria-current={active === item.id ? "page" : undefined}
              onClick={() => onNavigate(item.id)}
            >
              {item.label}
            </button>
          ))}

          <p className="oa-rail-label">Inspire</p>
          {inspire.map((item) => (
            <button
              key={item.label}
              type="button"
              className="oa-nav-btn"
              onClick={() => onNavigate(item.id)}
            >
              {item.label}
            </button>
          ))}

          <p className="oa-rail-label">More</p>
          {more.map((item) => (
            <button
              key={item}
              type="button"
              className="oa-nav-btn"
              aria-current={active === item ? "page" : undefined}
              onClick={() => onNavigate(item)}
            >
              {item}
            </button>
          ))}
        </>
      ) : null}

      <div className="oa-rail-foot">
        <p>
          {VIDEO_PRODUCT_FOCUS
            ? "Create video from text, images, or clips. Optional music on the timeline. Generative backends stay gated until approved."
            : "Create with Video, Image, Script, and Design. Generative backends stay gated until approved."}
        </p>
        {VIDEO_PRODUCT_FOCUS ? (
          <Link href="/workspaces" className="oa-nav-btn" style={{ marginTop: "0.65rem", display: "block", textAlign: "center" }}>
            Switch workspace
          </Link>
        ) : null}
      </div>
    </aside>
  );
}
