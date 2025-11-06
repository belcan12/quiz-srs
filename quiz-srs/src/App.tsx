import { useEffect, useMemo, useState } from "react";
import { DECK as DEFAULT_DECK } from "./deck";
import {
  loadProgress, saveProgress,
  nextCard, review,
  loadDeck, addCard, removeCard,
  toCSV, fromCSV
} from "./srs";
import type { Card } from "./types";
import "./styles.css";

function speak(text: string, lang: string) {
  try{
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;              // t.ex. "en-US" eller "sv-SE"
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }catch {/* ignore */}
}

export default function App() {
  // state
  const [deck, setDeck] = useState<Card[]>(() => loadDeck(DEFAULT_DECK));
  const [progress, setProgress] = useState(() => loadProgress());
  const [showBack, setShowBack] = useState(false);
  const [ttsLang, setTtsLang] = useState("en-US");

  // derive
  const current = useMemo(() => nextCard(deck, progress), [deck, progress]);
  const dueCount = useMemo(
    () => deck.filter(c => (progress[c.id]?.dueAt ?? 0) <= Date.now()).length,
    [deck, progress]
  );

  // hotkeys
  useEffect(() => {
    function onKey(e: KeyboardEvent){
      if(!current) return;
      if(e.key === " "){ setShowBack(s => !s); e.preventDefault(); }
      if(e.key === "1"){ handleGrade("again"); }
      if(e.key === "2"){ handleGrade("hard"); }
      if(e.key === "3"){ handleGrade("good"); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current]);

  // actions
  function handleGrade(g: "again"|"hard"|"good"){
    if(!current) return;
    const next = review(current.id, g, progress);
    setProgress(next);
    saveProgress(next);
    setShowBack(false);
  }

  function handleAddCard(front: string, back: string){
    if(!front.trim() && !back.trim()) return;
    const next = addCard(deck, { front: front.trim(), back: back.trim() });
    setDeck(next);
  }

  function handleRemoveCard(id: string){
    const res = removeCard(deck, progress, id);
    setDeck(res.deck);
    setProgress(res.progress);
  }

  async function handleImportCSV(file: File){
    const text = await file.text();
    const rows = fromCSV(text);
    if(!rows.length) return;
    let next = deck.slice();
    for(const r of rows) next = addCard(next, r);
    setDeck(next);
  }

  function handleExportCSV(){
    const csv = toCSV(deck);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "quiz-srs-cards.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  function resetAll(){
    localStorage.clear();
    location.reload();
  }

  return (
    <div className="wrap">
      <h1>Flashcards (SRS, enkel)</h1>
      <p className="muted">
        Due: {dueCount} / {deck.length} · Tangenter: <kbd>Space</kbd> flip · <kbd>1</kbd> Again · <kbd>2</kbd> Hard · <kbd>3</kbd> Good
      </p>

      {/* settings */}
      <div className="card" style={{display:"flex", gap:12, alignItems:"center", flexWrap:"wrap"}}>
        <label>
          <span className="lbl">TTS-språk:</span>{" "}
          <select value={ttsLang} onChange={e=>setTtsLang(e.target.value)}>
            <option value="en-US">en-US</option>
            <option value="sv-SE">sv-SE</option>
            <option value="fr-FR">fr-FR</option>
          </select>
        </label>
        <div style={{flex:1}} />
        <button className="btn" onClick={handleExportCSV}>Exportera CSV</button>
        <label className="btn" style={{position:"relative", overflow:"hidden"}}>
          Importera CSV
          <input type="file" accept=".csv,text/csv" style={{position:"absolute", inset:0, opacity:0}} onChange={e=>{
            const f = e.target.files?.[0]; if(f) handleImportCSV(f);
            e.currentTarget.value = "";
          }}/>
        </label>
        <button className="btn" onClick={resetAll}>Återställ allt</button>
      </div>

      {/* study card */}
      {!current ? (
        <div className="card">
          <h2>Klar för nu ✨</h2>
          <p className="muted">Inga kort due. Lägg till fler kort nedan eller kom tillbaka senare.</p>
        </div>
      ) : (
        <div className="card">
          <div className="flip" onClick={() => setShowBack(s => !s)}>
            <h2>{showBack ? "Svar" : "Fråga"}</h2>
            <p style={{fontSize: "20px", lineHeight: 1.5}}>
              {showBack ? current.back : current.front}
            </p>
          </div>

          <div className="row" style={{marginTop:12}}>
            <button className="btn" onClick={() => speak(showBack ? current.back : current.front, ttsLang)}>🔊 Läs upp</button>
            <button className="btn" onClick={() => setShowBack(s=>!s)}>⤾ Vänd (Space)</button>
          </div>

          <div className="row" style={{marginTop:12}}>
            <button className="btn" onClick={() => handleGrade("again")}>1 · Again</button>
            <button className="btn" onClick={() => handleGrade("hard")}>2 · Hard</button>
            <button className="btn primary" onClick={() => handleGrade("good")}>3 · Good</button>
          </div>
        </div>
      )}

      {/* add card */}
      <AddCard onAdd={handleAddCard} />

      {/* list / manage cards (snabb översikt) */}
      <div className="card">
        <h2>Kort ({deck.length})</h2>
        <ul style={{margin:0, paddingLeft:18}}>
          {deck.map(c => (
            <li key={c.id} style={{margin:"6px 0"}}>
              <code>{c.front}</code> <span className="muted">→</span> <code>{c.back}</code>
              <button className="btn" style={{marginLeft:8}} onClick={()=>handleRemoveCard(c.id)}>Ta bort</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// --- little controlled form for adding a card ---
function AddCard({ onAdd }: { onAdd: (front:string, back:string)=>void }){
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  return (
    <div className="card">
      <h2>Nytt kort</h2>
      <div className="row" style={{gap:8}}>
        <input className="input" placeholder="Framsida (fråga/term)"
               value={front} onChange={e=>setFront(e.target.value)} />
        <input className="input" placeholder="Baksida (svar/definition)"
               value={back} onChange={e=>setBack(e.target.value)} />
        <button className="btn primary" onClick={()=>{
          onAdd(front, back);
          setFront(""); setBack("");
        }}>Lägg till</button>
      </div>
    </div>
  );
}
