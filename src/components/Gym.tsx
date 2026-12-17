"use client";

import { useEffect, useRef, useState } from "react";
import { CATEGORIES, type Equipment } from "@/lib/types";
import { api, compressImage } from "./api";
import { Banner, Photo } from "./Photo";

export function Gym({ profileId }: { profileId: "mom" | "dad" }) {
  const [items, setItems] = useState<Equipment[] | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState("");
  const [editing, setEditing] = useState<Equipment | null>(null);
  const [manual, setManual] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Machine");
  const [muscles, setMuscles] = useState("");
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  function load() {
    return api<{ equipment: Equipment[] }>("/api/equipment")
      .then((data) => setItems(data.equipment))
      .catch((err: Error) => setError(err.message));
  }

  useEffect(() => {
    void load();
  }, [profileId]);

  function openEdit(item: Equipment) {
    setEditing(item);
    setName(item.labeled ? item.name : "");
    setCategory(item.category || "Machine");
    setMuscles(item.muscles);
  }

  async function upload(list: FileList | null) {
    if (!list || list.length === 0) return;
    setBusy("Reading photos…");
    setError("");
    setInfo("");
    try {
      const form = new FormData();
      const files = [...list].slice(0, 8);
      for (let i = 0; i < files.length; i += 1) {
        setBusy(`Reading photo ${i + 1} of ${files.length}…`);
        const blob = await compressImage(files[i]);
        form.append("photos", blob, `machine-${i + 1}.jpg`);
      }
      setBusy("Saving photos…");
      const data = await api<{ equipment: Equipment[]; message?: string }>("/api/equipment", { method: "POST", body: form });
      await load();
      setInfo(data.message || "Photos saved. Check the names.");
      const needs = data.equipment.find((item) => !item.labeled) ?? data.equipment[0];
      if (needs) openEdit(needs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The photos did not save.");
    } finally {
      setBusy("");
      if (camera.current) camera.current.value = "";
      if (gallery.current) gallery.current.value = "";
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setBusy("Saving…");
    setError("");
    try {
      const data = await api<{ equipment: Equipment }>(`/api/equipment/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name, category, muscles }),
      });
      setItems((current) => current?.map((item) => (item.id === data.equipment.id ? data.equipment : item)) ?? [data.equipment]);
      setEditing(null);
      setInfo("Name saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the name.");
    } finally {
      setBusy("");
    }
  }

  async function remove() {
    if (!editing) return;
    setBusy("Removing…");
    try {
      await api(`/api/equipment/${editing.id}`, { method: "DELETE" });
      setItems((current) => current?.filter((item) => item.id !== editing.id) ?? []);
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove it.");
    } finally {
      setBusy("");
    }
  }

  async function addManual() {
    setBusy("Saving…");
    setError("");
    try {
      const data = await api<{ equipment: Equipment[] }>("/api/equipment", {
        method: "POST",
        body: JSON.stringify({ name, category, muscles }),
      });
      setItems((current) => [...(data.equipment ?? []), ...(current ?? [])]);
      setManual(false);
      setName("");
      setMuscles("");
      setInfo("Machine added.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add it.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="stack">
      <div>
        <h1>Gym machines</h1>
        <p className="muted">Photos from Vim + Vigor Reserve, shared by Mom and Dad. Workouts use these pictures.</p>
      </div>
      <Banner kind="bad">{error}</Banner>
      <Banner kind="good">{info}</Banner>
      {busy ? <p className="note">{busy}</p> : null}
      <input ref={camera} hidden type="file" accept="image/*" capture="environment" onChange={(event) => void upload(event.target.files)} />
      <input ref={gallery} hidden type="file" accept="image/*" multiple onChange={(event) => void upload(event.target.files)} />
      <button className="btn primary" type="button" disabled={Boolean(busy)} onClick={() => camera.current?.click()}>
        Take a photo
      </button>
      <button className="btn green" type="button" disabled={Boolean(busy)} onClick={() => gallery.current?.click()}>
        Choose from gallery
      </button>
      <button
        className="btn ghost"
        type="button"
        onClick={() => {
          setManual((open) => !open);
          setName("");
          setMuscles("");
          setCategory("Machine");
        }}
      >
        Type a machine name
      </button>
      {manual ? (
        <div className="card stack">
          <MachineFields name={name} category={category} muscles={muscles} onName={setName} onCategory={setCategory} onMuscles={setMuscles} />
          <button className="btn primary" type="button" disabled={Boolean(busy)} onClick={() => void addManual()}>
            Save machine
          </button>
        </div>
      ) : null}
      {items && items.length === 0 ? (
        <div className="card">
          <h2>No machines yet</h2>
          <p>Take a photo of each machine you like. You can name it if we cannot read the label.</p>
        </div>
      ) : null}
      {items?.map((item) => (
        <article key={item.id} className="card stack">
          <h2>{item.labeled ? item.name : "Needs a name"}</h2>
          <p className="muted">{[item.category, item.muscles].filter(Boolean).join(" · ") || "Add a name so workouts can use it."}</p>
          <Photo id={item.hasPhoto ? item.id : null} alt={item.name} />
          <button className="btn ghost" type="button" onClick={() => openEdit(item)}>
            {item.labeled ? "Edit name" : "Name this machine"}
          </button>
        </article>
      ))}
      {editing ? (
        <div className="sheet" role="dialog" aria-label="Name this machine">
          <div className="panel stack">
            <h2>{editing.labeled ? "Edit machine" : "Name this machine"}</h2>
            <Photo id={editing.hasPhoto ? editing.id : null} alt={name || "Machine photo"} />
            {!editing.labeled ? <p>Type the name printed on the machine.</p> : null}
            <MachineFields name={name} category={category} muscles={muscles} onName={setName} onCategory={setCategory} onMuscles={setMuscles} />
            <button className="btn primary" type="button" disabled={Boolean(busy)} onClick={() => void saveEdit()}>
              Save machine
            </button>
            <button className="btn ghost" type="button" disabled={Boolean(busy)} onClick={() => void remove()}>
              Delete machine
            </button>
            <button className="btn ghost" type="button" onClick={() => setEditing(null)}>
              Close
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function MachineFields({
  name,
  category,
  muscles,
  onName,
  onCategory,
  onMuscles,
}: {
  name: string;
  category: string;
  muscles: string;
  onName: (value: string) => void;
  onCategory: (value: string) => void;
  onMuscles: (value: string) => void;
}) {
  return (
    <>
      <label className="field">
        Machine name
        <input value={name} onChange={(event) => onName(event.target.value)} placeholder="Leg press" />
      </label>
      <label className="field">
        Type
        <select value={category} onChange={(event) => onCategory(event.target.value)}>
          {CATEGORIES.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label className="field">
        Muscles
        <input value={muscles} onChange={(event) => onMuscles(event.target.value)} placeholder="Quads and glutes" />
      </label>
    </>
  );
}
