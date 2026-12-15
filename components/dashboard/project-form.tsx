"use client";

import { useState, type FormEvent } from "react";
import type { Project } from "@/features/projects/types";

const contentOptions = [
  "Videos",
  "Images",
  "Carousels",
  "Social posts",
  "Blogs and articles",
];

const languages = [
  "Hinglish",
  "English",
  "Hindi",
  "Bengali",
  "Tamil",
  "Telugu",
  "Marathi",
  "Gujarati",
  "Kannada",
  "Malayalam",
  "Punjabi",
];

const frequencies = [
  "1 post per day",
  "2 posts per day",
  "3 posts per day",
  "5 posts per week",
  "Custom schedule",
];

type ProjectFormProps = {
  onSave: (project: Project) => void | Promise<void>;
  onCancel: () => void;
};

export default function ProjectForm({ onSave, onCancel }: ProjectFormProps) {
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("General Business");
  const [brand, setBrand] = useState("");
  const [audience, setAudience] = useState("");
  const [language, setLanguage] = useState("Hinglish");
  const [frequency, setFrequency] = useState("1 post per day");
  const [contentTypes, setContentTypes] = useState<string[]>(["Videos"]);
  const [saving, setSaving] = useState(false);

  function toggleContent(type: string) {
    setContentTypes((current) =>
      current.includes(type)
        ? current.filter((item) => item !== type)
        : [...current, type]
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      await onSave({
        id: Date.now(),
        name,
        industry,
        brand,
        audience,
        language,
        contentTypes,
        frequency,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="oa-studio-panel" style={{ maxWidth: "42rem", margin: "0 auto" }}>
      <div className="oa-banner">
        <p className="eyebrow">Projects</p>
        <h1>Create a content project</h1>
        <p className="lead">Save a reusable brief for Video, Image, and Script work in this workspace.</p>
      </div>

      <form onSubmit={handleSubmit} className="oa-card" style={{ display: "grid", gap: "0.85rem" }}>
        <label className="oa-field">
          Project name *
          <input
            id="project-name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Spring product launch"
          />
        </label>

        <label className="oa-field">
          Industry *
          <input
            id="project-industry"
            required
            value={industry}
            onChange={(event) => setIndustry(event.target.value)}
            placeholder="General Business or enter any industry"
          />
        </label>

        <label className="oa-field">
          Brand / Company name
          <input
            id="project-brand"
            value={brand}
            onChange={(event) => setBrand(event.target.value)}
            placeholder="Enter company or brand name"
          />
        </label>

        <label className="oa-field">
          Target audience
          <input
            id="project-audience"
            value={audience}
            onChange={(event) => setAudience(event.target.value)}
            placeholder="e.g. People interested in your product or service"
          />
        </label>

        <label className="oa-field">
          Content language
          <select
            id="project-language"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          >
            {languages.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </label>

        <fieldset style={{ margin: 0, border: "none", padding: 0 }}>
          <legend style={{ fontSize: "0.82rem", fontWeight: 650, marginBottom: "0.55rem" }}>Content types</legend>
          <div style={{ display: "grid", gap: "0.5rem", gridTemplateColumns: "repeat(auto-fit, minmax(10rem, 1fr))" }}>
            {contentOptions.map((type) => (
              <label
                key={type}
                className="oa-card"
                style={{
                  display: "flex",
                  cursor: "pointer",
                  alignItems: "center",
                  gap: "0.55rem",
                  padding: "0.7rem 0.85rem",
                  margin: 0,
                  borderColor: contentTypes.includes(type) ? "rgba(200, 245, 66, 0.45)" : undefined,
                }}
              >
                <input
                  type="checkbox"
                  checked={contentTypes.includes(type)}
                  onChange={() => toggleContent(type)}
                  style={{ accentColor: "var(--oa-accent)" }}
                />
                <span style={{ fontSize: "0.85rem" }}>{type}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="oa-field">
          Publishing frequency
          <select
            id="project-frequency"
            value={frequency}
            onChange={(event) => setFrequency(event.target.value)}
          >
            {frequencies.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </label>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.35rem" }}>
          <button
            type="submit"
            disabled={contentTypes.length === 0 || saving}
            className="oa-btn oa-btn-primary"
          >
            {saving ? "Saving project…" : "Save project"}
          </button>
          <button type="button" onClick={onCancel} className="oa-btn oa-btn-ghost">
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
