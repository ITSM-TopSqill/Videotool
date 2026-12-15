"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PageNavActions } from "@/components/navigation/page-nav-actions";

const collections = [
  { name: "Real estate", color: "#a6dfc4", topics: ["Penthouse at golden hour", "A home that feels like Sunday", "The quiet luxury residence", "Walk through the light-filled loft", "A new view of city living", "Modern villa, slower mornings", "Design details worth noticing", "From front door to rooftop", "A home made for gathering", "The neighborhood, in a minute"] },
  { name: "Product", color: "#f7cf75", topics: ["The everyday object, elevated", "Made for the morning ritual", "One detail changes everything", "A product in its element", "From sketch to shelf", "The satisfying close-up", "A little upgrade, every day", "Designed to be picked up", "Meet your new favorite", "A studio product story"] },
  { name: "Travel", color: "#80c9ef", topics: ["48 hours by the sea", "A train window daydream", "The city before it wakes", "Postcard from the mountains", "A hidden street worth finding", "One sunset, no plans", "A weekend in warm colors", "The long way to the coast", "A quiet stay in the hills", "Follow the afternoon light"] },
  { name: "Fashion", color: "#e8a7cf", topics: ["New season, soft light", "A look in motion", "Studio-to-street styling", "The texture tells the story", "An editorial in the city", "Three ways to wear it", "Color study: after dark", "The details of getting dressed", "A collection takes shape", "Effortless, from every angle"] },
  { name: "Food", color: "#ed9877", topics: ["The perfect first pour", "A table set for golden hour", "Fresh from the neighborhood", "A recipe passed around", "The beautiful little bakery", "From market basket to table", "A slow Sunday lunch", "The sound of something sizzling", "One dessert, all the drama", "A coffee break worth keeping"] },
  { name: "Automotive", color: "#9bb6f4", topics: ["A midnight city drive", "Form meets open road", "The details in the driver's seat", "Coastline, curves, and chrome", "A new kind of daily drive", "Light trails after dark", "The road out of town", "A closer look at the silhouette", "Crafted for the long way", "Parked in the perfect light"] },
  { name: "Nature", color: "#9fd878", topics: ["A forest in the first light", "Ocean air, slower pace", "Wildflowers along the way", "The mountain holds the sun", "Rain on a summer garden", "A minute beside the river", "The world after the rain", "Golden fields in motion", "Quiet moments outdoors", "Where the trail opens up"] },
  { name: "Lifestyle", color: "#e6b37e", topics: ["A softer start to the day", "Small rituals, big feeling", "Sunday at home", "Make room for the good stuff", "A workspace with breathing room", "The art of the evening reset", "A day that feels like yours", "Objects with a story", "At home in warm light", "A little pause in the week"] },
  { name: "Music", color: "#be9ff1", topics: ["The room before the show", "A soundcheck in color", "Vinyl, late light, and quiet", "An artist between songs", "The city after the encore", "A rhythm in the everyday", "Backstage in soft focus", "A night made of sound", "One chorus, one memory", "The record shop afternoon"] },
  { name: "Motion art", color: "#8de0dc", topics: ["Liquid color study", "Shapes finding their rhythm", "A chrome world in motion", "Dream logic in vivid blue", "Soft geometry, bold energy", "A slow bloom of color", "Light moving through glass", "A loop that feels endless", "Sculptural forms at play", "A little surreal, a lot alive"] },
];

const reels = collections.flatMap((collection, collectionIndex) => collection.topics.map((title, itemIndex) => ({
  id: `${collectionIndex}-${itemIndex}`,
  title,
  category: collection.name,
  color: collection.color,
  image: `${collection.name.toLowerCase().replaceAll(" ", "-")}-${String(itemIndex + 1).padStart(2, "0")}`,
  variant: (collectionIndex * 3 + itemIndex) % 8,
})));
// Keep the homepage focused: one curated, three-shot demo per category.
const demoReels = collections.map((collection) => reels.find((reel) => reel.category === collection.name)!);
const categories = ["All ideas", ...collections.map(({ name }) => name)];

export function StudioHome() {
  const [category, setCategory] = useState("All ideas");
  const [query, setQuery] = useState("");
  const visibleReels = useMemo(() => demoReels.filter((reel) =>
    (category === "All ideas" || reel.category === category) &&
    `${reel.title} ${reel.category}`.toLowerCase().includes(query.toLowerCase().trim()),
  ), [category, query]);

  return (
    <main className="home-page">
      <header className="home-nav">
        <Link href="/" className="home-brand" aria-label="Universal AI Studio home"><span className="home-brand-mark">U</span><span>UNIVERSAL <b>AI</b><small>VIDEO STUDIO</small></span></Link>
        <nav className="home-nav-links" aria-label="Main navigation"><a href="#discover">Discover</a><a href="#collections">Collections</a></nav>
        <div className="home-nav-actions"><PageNavActions className="home-page-nav" /><Link className="home-signin" href="/login">Sign in</Link><Link className="home-create" href="/workspaces">Open studio <span aria-hidden>↗</span></Link></div>
      </header>

      <section className="home-hero" id="discover">
        <div className="home-hero-copy"><span className="home-kicker"><i /> YOUR NEXT GREAT VIDEO STARTS HERE</span><h1>Make something<br /><em>impossible to scroll past.</em></h1><p>Explore a hundred visual starting points. Find a look, borrow a spark, and shape it into a video that feels like yours.</p><div className="home-hero-actions"><a className="home-create home-create-large" href="#reel-gallery">Explore 100 ideas <span aria-hidden>↓</span></a><Link className="home-secondary-cta" href="/workspaces">Create your video <span aria-hidden>↗</span></Link></div><div className="home-proof"><span className="home-proof-avatars"><i>R</i><i>P</i><i>✦</i></span><span><b>10 worlds. 100 ways in.</b><br />A fresh idea for every kind of story.</span></div></div>
        <div className="home-hero-art" aria-label="Abstract cinematic reel artwork"><div className="home-orbit orbit-one"/><div className="home-orbit orbit-two"/><div className="home-hero-glow"/><div className="home-hero-sculpture"><span/><span/><span/></div><div className="home-floating-tag tag-top">STORY STARTER <b>№ 001</b></div><div className="home-floating-tag tag-bottom"><i/> MADE FOR YOUR NEXT BIG IDEA</div><div className="home-hero-counter"><strong>100</strong><span>reel<br/>ideas</span></div></div>
      </section>

      <section className="home-collection-strip" id="collections"><div><span className="home-kicker">FIND YOUR FRAME</span><h2>A world of ways to tell it.</h2></div><p>Homes, products, places, people, and everything in between.</p><div className="home-collection-pills">{collections.slice(0, 6).map((item) => <button key={item.name} onClick={() => { setCategory(item.name); document.getElementById("reel-gallery")?.scrollIntoView({ behavior: "smooth" }); }}><i style={{ background: item.color }}/>{item.name}<span>10</span></button>)}</div></section>

      <section className="home-gallery" id="reel-gallery"><div className="home-gallery-heading"><div><span className="home-kicker">10 VIDEO CONCEPTS · PREVIEW ARTWORK</span><h2>Find the feeling.</h2></div><label className="home-search"><span aria-hidden>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search ideas or moods" aria-label="Search reel ideas" /><kbd>⌘ K</kbd></label></div><div className="home-filter-row"><div className="home-filters">{categories.map((item) => <button key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{item}</button>)}</div><span className="home-result-count">{visibleReels.length} ideas <span>↗</span></span></div><div className="home-reel-grid">{visibleReels.map((reel, index) => <article className="home-reel-card" key={reel.id}><div className="home-reel-poster" role="img" aria-label={`${reel.category} video concept artwork: ${reel.title}`} style={{ backgroundImage: `url("/reel-scenes/${reel.category.toLowerCase().replaceAll(" ", "-")}-demo-5s.webp")` }}><div className="poster-shade"/><span className="poster-label">UAS <i>·</i> {String(index + 1).padStart(2, "0")}</span><span className="poster-format">VIDEO CONCEPT</span><div className="poster-caption"><span>{reel.category.toUpperCase()}</span><strong>{reel.title}</strong></div><Link href="/workspaces" className="poster-use">Create this <span>↗</span></Link></div><div className="home-reel-meta"><span>{reel.category}</span><span>Video idea</span></div></article>)}</div>{visibleReels.length === 0 ? <div className="home-no-results">No ideas match that search. Try another word or category.</div> : null}</section>

      <footer className="home-footer"><Link href="/" className="home-brand"><span className="home-brand-mark">U</span><span>UNIVERSAL <b>AI</b><small>VIDEO STUDIO</small></span></Link><p>Bring your next idea to life.</p><Link href="/workspaces" className="home-create">Start creating <span>↗</span></Link></footer>
    </main>
  );
}
