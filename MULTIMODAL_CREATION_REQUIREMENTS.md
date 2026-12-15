# Multi-modal Creation Requirements

This document records the extension to the Universal AI Studio master product specification supplied by the user. It is a product target, not a claim that these capabilities are already implemented.

## Shared creation workspace

Studios should support relevant combinations of instructions, uploaded or existing images/video/audio, PDF/DOCX/PPTX documents, projects, brands, templates, and multiple assets. A consistent workflow selects studio and output, selects a supported creation method, gathers references and instructions, configures output, processes asynchronously when needed, then enables preview, editing, versioning, and export. The UI must be driven by actual adapter and local-pipeline capabilities.

## Video modes

- Text-to-video: brief/script/storyboard plus user or stock media, optional configured AI visuals, presenter, voice, music, captions, and rendering.
- Image-to-video: animate one or more still images, with motion controls only when a provider supports them.
- Video-to-video: distinguish AI transformation from conventional crop, transcode, re-edit, subtitles, branding, and effects.
- Clip-to-video: select, trim, order, transition, caption, brand, preview, and export user clips.
- Image-sequence-to-video: select a sequence of workspace images, assign timing and transitions, preview the ordered plan, and export a conventional slideshow video; provider-generated motion between images is a separate capability.
- Repurposing: investigate transcription, scene detection, highlights, reframing, audio enhancement, short cuts, translations, and branded variants as separate capabilities.
- Preserve controls for 10 seconds to 30 minutes; aspect ratios 16:9, 9:16, 1:1, 4:5; resolution targets HD, Full HD, and 4K only where verified. Long jobs must be resumable and scene-based.

## Creative, brochures, and presentations

- Creative Studio should distinguish text-to-image, image-to-image, reference-to-design, and creative-to-creative workflows. Multi-variation output should produce meaningfully different directions. Preserve source subject/logo details only where technically supported; never imply reference copying is authorized.
- Brochure Studio should support text, image, document, existing-brochure, and template inputs; multi-page editing; consistent layouts; branding; page order; and A4/A5/Letter/landscape/custom dimensions with print margins/bleed when supported.
- Presentation Studio should support text, document, image, existing-PPTX, and template inputs. Slides should have editable text, images, shapes, charts, and tables where supported. Flattened slide images must never be described as editable PPTX.
- Template Studio should describe preview, category, dimensions, style, supported formats, editable elements, required assets, and brand customization, and support safe upload where file parsing permits.

## Shared assets and repurposing

Build toward a workspace asset library for images, video, audio, logos, documents, presentations, templates, generated media, and exports. Support secure tenant-scoped upload, search, preview, metadata, categories/tags, version history, usage references, permissions, deduplication, and deletion. Derived outputs should retain source relationships. Cross-studio flows include document-to-presentation/brochure, PPTX-to-video, video-to-reels/posts/blog, audio-to-transcript/drafts, and image sets-to-brochure.

## Provider and quality contract

Each adapter advertises per-mode input types, transformations, outputs, resolution/duration/language limits, file limits, restrictions, cost estimates where known, hardware requirements, and license/commercial-use notes. Unsupported modes remain unavailable. Paid services and chargeable credentials require explicit user approval. No provider is called merely because an adapter is planned.

Every feature is a tenant-secure full-stack slice: frontend, backend, database, authorization, feedback states, automated tests, and real deliverable verification where practical. Verify video playback, scene order, audio/caption sync, aspect/resolution, and integrity; verify document page layouts and editability. Maintain a manual visual review checklist.

### Output quality checks

- Video: playback, scene order, audio, captions, resolution, aspect ratio, and visual consistency.
- Images/creatives: composition, readable text, branding, dimensions, and visual quality.
- Brochures: page consistency, typography, margins, image placement, complete content, and print suitability.
- Presentations: slide consistency, readability, editable elements, chart integrity, and layout quality.

Do not claim a mode works until an actual output has been created and checked.

### Autonomous implementation order

1. Shared asset management and uploads.
2. Text-to-video and clip-to-video.
3. Capability-gated image-to-video and video-to-video adapters.
4. Text-to-image and image-to-image creative workflows.
5. Brochure/pamphlet workflows.
6. PowerPoint creation and existing PPTX transformation.
7. Document-to-content and cross-studio repurposing.
8. Template expansion and production hardening.

Adjust ordering when dependencies justify it. Continue in small, reviewable full-stack slices. Routine implementation choices do not need approval; paid services, external costs, large model downloads, production credentials, and irreversible destructive changes do.

## Current scope boundary

The current Video Studio has a conventional FFmpeg assembly implementation. A project-local FFmpeg 9.0.2/ffprobe toolset was installed and used to generate and decode a real 10-second, 720×1280, 30 fps H.264/AAC two-scene test MP4. The fixture combines a source video clip with a still image, title/caption/brand overlays, embedded clip audio, and a separately recorded voice track. Extracted frames and decoded audio frequencies were inspected; this is a local acceptance fixture, not an AI-generated or customer project export. The durable worker has not yet processed a queued render into a workspace export. AI video/image transformation, speech synthesis, transcription, automatic research/fact checking, long-video repurposing, and presentation ingestion are not enabled. See `REQUIREMENT_CHECKLIST.md` for independently tracked verified and incomplete capabilities. Design Studio's current export state is recorded in `ROADMAP.md` and `DEVELOPMENT_REPORT.md`.
