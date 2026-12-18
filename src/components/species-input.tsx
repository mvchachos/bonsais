"use client";

import { useEffect, useState } from "react";

type Suggestion = { name: string; id: string; dataset: string };
type Labels = { species: string; hint: string; loading: string; unavailable: string; credit: string };

export function SpeciesInput({ labels }: { labels: Labels }) {
  const [value, setValue] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [selection, setSelection] = useState<Suggestion | null>(null);

  useEffect(() => {
    if (value.trim().length < 2 || selection?.name === value) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setStatus("loading");
      try {
        const response = await fetch(`/api/species?q=${encodeURIComponent(value.trim())}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Species search failed");
        const result: Suggestion[] = await response.json();
        setSuggestions(result);
        setStatus("idle");
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Species search failed", error);
          setSuggestions([]);
          setStatus("error");
        }
      }
    }, 350);

    return () => { clearTimeout(timer); controller.abort(); };
  }, [value, selection]);

  return (
    <label>
      {labels.species}
      <input
        name="species" required maxLength={200} list="species-options" value={value}
        aria-describedby="species-hint species-status"
        onChange={(event) => {
          const next = event.target.value;
          setValue(next);
          setSelection(suggestions.find((item) => item.name === next) ?? null);
          setStatus("idle");
        }}
      />
      <datalist id="species-options">
        {suggestions.map((item) => <option key={item.id} value={item.name} />)}
      </datalist>
      <input type="hidden" name="speciesDataset" value={selection?.dataset ?? ""} />
      <input type="hidden" name="speciesKey" value={selection?.id ?? ""} />
      <small id="species-hint">{labels.hint}</small>
      <small id="species-status" role="status">{status === "loading" ? labels.loading : status === "error" ? labels.unavailable : ""}</small>
      <small><a href="https://www.gbif.org/dataset/7ddf754f-d193-4cc9-b351-99906754a03b" target="_blank" rel="noreferrer">{labels.credit}</a></small>
    </label>
  );
}
