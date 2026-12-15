type OverviewProps = {
  projectCount: number;
  onCreateProject: () => void;
  onOpenVideo?: () => void;
  onOpenCreative?: () => void;
};

export default function Overview({ projectCount, onCreateProject, onOpenVideo, onOpenCreative }: OverviewProps) {
  return (
    <div>
      <div className="oa-banner">
        <p className="eyebrow">Say it, and it&apos;s made</p>
        <h1>Your creative workspace</h1>
        <p className="lead">
          OpenArt-style tools for Video, Image, Script, and Design — with a dominant canvas in each studio.
          Conventional export works now; generative AI stays gated until approved.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "1.1rem" }}>
          <button type="button" className="oa-btn oa-btn-primary" onClick={onOpenVideo || onCreateProject}>
            Create video
          </button>
          <button type="button" className="oa-btn" onClick={onOpenCreative || onCreateProject}>
            Create image
          </button>
          <button type="button" className="oa-btn oa-btn-ghost" onClick={onCreateProject}>
            + Project brief
          </button>
        </div>
      </div>

      <div className="oa-grid-stats">
        {[
          ["Projects", String(projectCount), "Saved briefs in this workspace"],
          ["Video Studio", "Ready", "Prepare → Save → Export MP4"],
          ["Image / Creative", "Library ready", "Upload + conventional assembly"],
          ["AI generation", "Gated", "No unpaid GPU / fake success"],
        ].map(([label, value, detail]) => (
          <div key={label} className="oa-stat">
            <div className="label">{label}</div>
            <div className="value">{value}</div>
            <div className="detail">{detail}</div>
          </div>
        ))}
      </div>

      {projectCount === 0 ? (
        <div className="oa-empty">
          <div>
            <strong>Empty, for now</strong>
            <p>Your first creation changes that. Start with Video or a project brief.</p>
            <button type="button" className="oa-btn oa-btn-primary" style={{ marginTop: "1rem" }} onClick={onOpenVideo || onCreateProject}>
              Start creating
            </button>
          </div>
        </div>
      ) : (
        <div className="oa-card">
          <h3>Continue creating</h3>
          <p>You have {projectCount} project brief{projectCount === 1 ? "" : "s"}. Open Video Studio to prepare and export, or manage briefs under Director Projects.</p>
          <button type="button" className="oa-btn oa-btn-primary" style={{ marginTop: "0.85rem" }} onClick={onOpenVideo || onCreateProject}>
            Open Video Studio →
          </button>
        </div>
      )}
    </div>
  );
}
