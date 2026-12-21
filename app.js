/*
 * Take Ten – Zahlenspiel (Standardregeln).
 * Start: 1 2 3 4 5 6 7 8 9 1 1 1 2 1 3 … 1 9, neun Zahlen je Zeile.
 * Ein Paar darf weg, wenn beide Zahlen gleich sind oder zusammen 10 ergeben und sie
 *   - in Leserichtung direkt aufeinander folgen (auch über das Zeilenende hinweg) oder
 *   - in derselben Spalte direkt untereinander stehen,
 * wobei bereits gestrichene Zahlen dazwischen nicht zählen. Volle gestrichene Zeilen verschwinden.
 * Geht nichts mehr: „Ergänzen“ hängt alle übrigen Zahlen in gleicher Reihenfolge hinten an.
 * Zusatzregeln (Einstellungen): Spielmodus „Zufall“ füllt die ersten drei Zeilen mit Zufallsziffern statt 1…19;
 * „Lindl-Diagonale“ erlaubt zusätzlich Paare, die schräg direkt aufeinander folgen (gestrichene dazwischen zählen nicht).
 * Spielstand, Verlauf und Zeit liegen nur im Browser (localStorage).
 */
(() => {
  "use strict";
  // Angezeigte Version; bei jeder neuen Version mit ?v= in index.html und sw.js hochzählen (siehe README)
  const VERSION = 7;
  const BREITE = 9;
  const SPEICHER = "taketen-spiel";
  const BEST = "taketen-bestzeit"; // klassisch ohne Diagonale; andere Varianten mit Endung, z. B. "-zufall-diagonale"
  // Grenzen (Sanity Checks): „Ergänzen“ verdoppelt die offenen Zahlen, ohne Grenze hängt der Browser ab ca. 10 000 Zellen.
  const MAX_ZELLEN = 1800;               // 200 Zeilen
  const MAX_VERLAUF = 5000;              // Schritte im Arbeitsspeicher (als kurze Texte, je ≤ 1800 Zeichen)
  const MAX_GESPEICHERT = 1500000;       // Zeichen in localStorage (iOS erlaubt ca. 5 MB je Adresse)

  // Zelle: Ziffer 1–9, gestrichen = negative Ziffer
  let z = [];
  let verlauf = []; // Schnappschüsse {z: Text wie "12ab…", zuege, ergaenzt}
  let zuege = 0, ergaenzt = 0;
  // Variante des laufenden Spiels (für die Bestzeit): Modus beim Start; Diagonale zählt, sobald sie im Spiel einmal an war
  let spielModus = "klassisch", spielDiagonale = false;
  let zeitBisher = 0, laeuftSeit = null; // aktive Spielzeit in ms
  let fertig = false;
  let gewaehlt = -1;
  let tippNr = -1;

  const $ = (id) => document.getElementById(id);

  // ---------- Einstellungen und Sprache ----------
  const EINSTELLUNGEN = "taketen-einstellungen";
  const TEXTE = window.TAKETEN_TEXTE || {};
  let einstellungen = { darstellung: "auto", sprache: "system", modus: "klassisch", diagonale: false };
  try { Object.assign(einstellungen, JSON.parse(localStorage.getItem(EINSTELLUNGEN)) || {}); } catch {}
  if (!["auto", "light", "dark"].includes(einstellungen.darstellung)) einstellungen.darstellung = "auto";
  if (!["system", "de", "en", "es"].includes(einstellungen.sprache)) einstellungen.sprache = "system";
  if (!["klassisch", "zufall"].includes(einstellungen.modus)) einstellungen.modus = "klassisch";
  einstellungen.diagonale = einstellungen.diagonale === true;

  function aktiveSprache() {
    if (einstellungen.sprache !== "system") return einstellungen.sprache;
    for (const l of navigator.languages || [navigator.language || ""]) {
      const k = String(l).slice(0, 2).toLowerCase();
      if (TEXTE[k]) return k;
    }
    return "en";
  }
  let sprache = aktiveSprache();
  function t(schluessel, ...werte) {
    const v = (TEXTE[sprache] || {})[schluessel] ?? (TEXTE.de || {})[schluessel] ?? schluessel;
    return typeof v === "function" ? v(...werte) : v;
  }
  const feld = $("feld");

  // ---------- Regeln ----------
  const offen = (i) => z[i] > 0;
  const wert = (i) => Math.abs(z[i]);
  const passt = (a, b) => wert(a) === wert(b) || wert(a) + wert(b) === 10;

  function naechsteOffen(i) {
    for (let k = i + 1; k < z.length; k++) if (offen(k)) return k;
    return -1;
  }
  function naechsteDarunter(i) {
    for (let k = i + BREITE; k < z.length; k += BREITE) if (offen(k)) return k;
    return -1;
  }
  function vorigeOffen(i) {
    for (let k = i - 1; k >= 0; k--) if (offen(k)) return k;
    return -1;
  }
  function naechsteDarueber(i) {
    for (let k = i - BREITE; k >= 0; k -= BREITE) if (offen(k)) return k;
    return -1;
  }
  // Lindl-Diagonale: nächste offene Zahl schräg, zeilen = ±1 (unten/oben), spalten = ±1 (rechts/links); kein Umbruch am Rand
  function naechsteSchraeg(i, zeilen, spalten) {
    for (let k = i + zeilen * BREITE + spalten, s = (i % BREITE) + spalten; k >= 0 && k < z.length && s >= 0 && s < BREITE;
      k += zeilen * BREITE + spalten, s += spalten) if (offen(k)) return k;
    return -1;
  }
  const schraeg = (i) => einstellungen.diagonale
    ? [naechsteSchraeg(i, -1, -1), naechsteSchraeg(i, -1, 1), naechsteSchraeg(i, 1, -1), naechsteSchraeg(i, 1, 1)] : [];
  // die Zahlen, mit denen i ein Paar bilden darf, wenn sie passen (vier, mit Diagonale acht)
  const nachbarn = (i) =>
    [...new Set([vorigeOffen(i), naechsteOffen(i), naechsteDarueber(i), naechsteDarunter(i), ...schraeg(i)])].filter((k) => k >= 0);
  function erlaubt(a, b) {
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a >= z.length || b >= z.length) return false;
    if (a === b || !offen(a) || !offen(b) || !passt(a, b)) return false;
    const [i, j] = a < b ? [a, b] : [b, a];
    if (naechsteOffen(i) === j || naechsteDarunter(i) === j) return true;
    return einstellungen.diagonale && (naechsteSchraeg(i, 1, -1) === j || naechsteSchraeg(i, 1, 1) === j);
  }
  function allePaare() {
    // ein Durchlauf von hinten: nächste offene Zahl rechts, je Spalte darunter und je Diagonale darunter (linear statt quadratisch)
    const paare = [];
    const unten = new Array(BREITE).fill(-1);
    const diag = einstellungen.diagonale;
    const rechtsUnten = new Map(), linksUnten = new Map(); // Schlüssel: Zeile − Spalte bzw. Zeile + Spalte
    let rechts = -1;
    for (let i = z.length - 1; i >= 0; i--) {
      if (!offen(i)) continue;
      const s = i % BREITE, zeile = (i - s) / BREITE;
      const kandidaten = [rechts, unten[s]];
      if (diag) kandidaten.push(rechtsUnten.get(zeile - s) ?? -1, linksUnten.get(zeile + s) ?? -1);
      for (const k of new Set(kandidaten)) if (k >= 0 && passt(i, k)) paare.push([i, k]);
      rechts = i; unten[s] = i;
      if (diag) { rechtsUnten.set(zeile - s, i); linksUnten.set(zeile + s, i); }
    }
    return paare.reverse();
  }
  function leereZeilenEntfernen() {
    for (let s = Math.floor((z.length - 1) / BREITE) * BREITE; s >= 0; s -= BREITE) {
      const zeile = z.slice(s, s + BREITE);
      if (zeile.every((v) => v < 0)) z.splice(s, zeile.length);
    }
  }
  const startfeld = () => {
    // Zufall: so viele Zahlen wie klassisch (drei Zeilen), jede Ziffer 1–9 gleich wahrscheinlich
    if (einstellungen.modus === "zufall") {
      const n = new Uint32Array(3 * BREITE);
      crypto.getRandomValues(n);
      return [...n].map((x) => (x % 9) + 1);
    }
    const ziffern = [];
    for (let n = 1; n <= 19; n++) if (n !== 10) ziffern.push(...String(n).split("").map(Number));
    return ziffern;
  };

  // ---------- Variante ----------
  const bestSchluessel = () => BEST + (spielModus === "zufall" ? "-zufall" : "") + (spielDiagonale ? "-diagonale" : "");
  const varianteText = () => [t(spielModus), spielDiagonale ? t("diagonale") : null].filter(Boolean).join(" · ");
  function frischesSpiel() {
    z = startfeld(); verlauf = []; zuege = 0; ergaenzt = 0; zeitBisher = 0; laeuftSeit = null; fertig = false;
    spielModus = einstellungen.modus; spielDiagonale = einstellungen.diagonale;
  }

  // ---------- Zeit ----------
  const zeitJetzt = () => zeitBisher + (laeuftSeit ? performance.now() - laeuftSeit : 0);
  function uhrAn() { if (!fertig && laeuftSeit === null && zuege + ergaenzt > 0) laeuftSeit = performance.now(); }
  function uhrAus() { if (laeuftSeit !== null) { zeitBisher += performance.now() - laeuftSeit; laeuftSeit = null; } }
  function zeitText(ms) {
    const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sek = s % 60;
    const zz = (n) => String(n).padStart(2, "0");
    return h ? `${h}:${zz(m)}:${zz(sek)}` : `${m}:${zz(sek)}`;
  }

  // ---------- Speichern ----------
  const kodieren = (a) => a.map((v) => (v > 0 ? String(v) : "abcdefghi"[-v - 1])).join("");
  const dekodieren = (s) => [...s].map((c) => (c >= "1" && c <= "9" ? +c : -("abcdefghi".indexOf(c) + 1)));

  const gueltigerText = (s) => typeof s === "string" && s.length <= MAX_ZELLEN && /^[1-9a-i]*$/.test(s);
  const zahl = (v) => (Number.isFinite(+v) && +v >= 0 ? Math.floor(+v) : 0);

  // Gespeichert wird gebündelt (nicht bei jedem Tippen) und immer beim Verlassen der Seite.
  let speicherTimer = null;
  function speichern() { clearTimeout(speicherTimer); speicherTimer = setTimeout(jetztSpeichern, 400); }
  function jetztSpeichern() {
    clearTimeout(speicherTimer);
    // Verlauf von hinten auffüllen, bis die Größengrenze erreicht ist
    const v = [];
    let groesse = z.length;
    for (let k = verlauf.length - 1; k >= 0 && groesse + verlauf[k].z.length + 20 < MAX_GESPEICHERT; k--) {
      v.push([verlauf[k].z, verlauf[k].zuege, verlauf[k].ergaenzt]);
      groesse += verlauf[k].z.length + 20;
    }
    v.reverse();
    // passt es trotzdem nicht (Speicher voll), mit immer kürzerem Verlauf erneut versuchen
    for (let n = v.length; ; n = Math.floor(n / 2)) {
      try {
        localStorage.setItem(SPEICHER, JSON.stringify({ z: kodieren(z), zuege, ergaenzt, zeit: zeitJetzt(), fertig, modus: spielModus, diagonale: spielDiagonale, verlauf: v.slice(v.length - n) }));
        return;
      } catch {
        if (n === 0) return; // privates Fenster o. Ä.: Spiel läuft trotzdem
      }
    }
  }
  function laden() {
    let d;
    try { d = JSON.parse(localStorage.getItem(SPEICHER)); } catch { d = null; }
    if (!d || !gueltigerText(d.z) || !d.z.length) return false;
    z = dekodieren(d.z);
    zuege = zahl(d.zuege); ergaenzt = zahl(d.ergaenzt); zeitBisher = zahl(d.zeit);
    fertig = d.fertig === true && z.every((x) => x < 0);
    // Spielstände von vor Version 7 kennen keine Variante: klassisch, Diagonale wie gerade eingestellt (vorsichtig)
    spielModus = d.modus === "zufall" ? "zufall" : "klassisch";
    spielDiagonale = typeof d.diagonale === "boolean" ? d.diagonale : einstellungen.diagonale;
    verlauf = (Array.isArray(d.verlauf) ? d.verlauf : [])
      .filter((e) => Array.isArray(e) && gueltigerText(e[0]) && e[0].length)
      .slice(-MAX_VERLAUF)
      .map(([s, zu, er]) => ({ z: s, zuege: zahl(zu), ergaenzt: zahl(er) }));
    return true;
  }

  // ---------- Spielzüge ----------
  function merken() {
    verlauf.push({ z: kodieren(z), zuege, ergaenzt });
    if (verlauf.length > MAX_VERLAUF) verlauf.splice(0, verlauf.length - MAX_VERLAUF);
  }

  function streichen(a, b) {
    if (fertig || !erlaubt(a, b)) return;
    merken();
    z[a] = -z[a]; z[b] = -z[b];
    zuege++;
    uhrAn();
    leereZeilenEntfernen();
    nachZug();
  }

  function ergaenzen() {
    if (fertig) return;
    const rest = z.filter((v) => v > 0);
    if (!rest.length) return;
    // Standardregel: erst ergänzen, wenn kein Paar mehr geht (verhindert auch versehentliches Mehrfachtippen)
    const paare = allePaare().length;
    if (paare) {
      meldung(paare === 1 ? t("nochEinPaar") : t("nochPaare", paare));
      return;
    }
    if (z.length + rest.length > MAX_ZELLEN) {
      meldung(t("zuGross", MAX_ZELLEN / BREITE));
      return;
    }
    merken();
    const alt = z.length;
    z.push(...rest);
    ergaenzt++;
    uhrAn();
    nachZug(alt);
    const erste = feld.children[alt];
    if (erste) erste.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function rueckgaengig() {
    const v = verlauf.pop();
    if (!v) return;
    z = dekodieren(v.z); zuege = v.zuege; ergaenzt = v.ergaenzt;
    if (fertig) { fertig = false; $("geloest").hidden = true; }
    nachZug();
  }

  function neuesSpiel(fragen = true) {
    if (fragen && !fertig && zuege + ergaenzt > 0 && !confirm(t("verwerfen"))) return;
    frischesSpiel();
    $("geloest").hidden = true;
    nachZug();
    window.scrollTo({ top: 0 });
  }

  function nachZug(neuAb = -1) {
    gewaehlt = -1; tippNr = -1;
    if (!fertig && z.every((v) => v < 0)) geloest();
    speichern();
    zeichnen(neuAb);
  }

  function geloest() {
    uhrAus();
    fertig = true;
    const ms = zeitBisher;
    let best = null;
    const schluessel = bestSchluessel();
    try { best = +localStorage.getItem(schluessel) || null; } catch {}
    const neueBest = !best || ms < best;
    if (neueBest) try { localStorage.setItem(schluessel, String(Math.round(ms))); } catch {}
    ergebnis = { ms, best, neueBest };
    geloestTexte();
    $("geloest").hidden = false;
  }
  let ergebnis = null;
  function geloestTexte() {
    if (!ergebnis) return;
    $("gesamtzeit").textContent = zeitText(ergebnis.ms);
    $("statistik").textContent = t("statistik", zuege, ergaenzt);
    $("variante").textContent = varianteText();
    $("bestzeit").textContent = ergebnis.neueBest ? t("neueBestzeit") : t("bestzeit", zeitText(ergebnis.best));
  }

  // ---------- Anzeige ----------
  function zeichnen(neuAb = -1) {
    const n = Math.ceil(z.length / BREITE) * BREITE;
    while (feld.children.length < n) {
      const b = document.createElement("button");
      b.className = "zelle";
      b.dataset.i = feld.children.length;
      feld.appendChild(b);
    }
    while (feld.children.length > n) feld.lastChild.remove();
    for (let i = 0; i < n; i++) {
      const b = feld.children[i];
      const leer = i >= z.length;
      b.textContent = leer ? "" : wert(i);
      b.className = "zelle" + (leer ? " leer" : offen(i) ? "" : " weg") + (i === gewaehlt ? " gewaehlt" : "") +
        (neuAb >= 0 && i >= neuAb && !leer ? " neu" : "");
      b.disabled = leer || !offen(i);
      b.setAttribute("aria-label", leer ? "" : `${wert(i)}${offen(i) ? "" : ", " + t("gestrichen")}`);
    }
    const paare = allePaare();
    const offenAnz = z.filter((v) => v > 0).length;
    $("zaehler").textContent = paare.length;
    $("zaehler").classList.toggle("null", paare.length === 0);
    $("rueckgaengig").disabled = verlauf.length === 0;
    $("hinweis").disabled = fertig;
    $("ergaenzen").disabled = fertig || offenAnz === 0;
    $("ergaenzen").classList.toggle("betont", !fertig && offenAnz > 0 && paare.length === 0);
    $("info").textContent = t("uebrig", offenAnz);
    meldung(!fertig && offenAnz > 0 && paare.length === 0 ? t("keinPaar") : "");
    randzahlen();
  }

  // Randband: Nachbarn der ausgewählten Zahl, die über dem Kopf oder unter der Leiste verdeckt sind,
  // erscheinen in ihrer Spalte am Rand und lassen sich dort antippen wie die Zelle selbst.
  const rand = $("rand");
  const band = { oben: rand.querySelector(".oben"), unten: rand.querySelector(".unten") };
  function randzahlen() {
    rand.querySelectorAll(".randzahl").forEach((e) => e.remove());
    const sichtbarOben = document.querySelector("header").getBoundingClientRect().bottom;
    const sichtbarUnten = $("leiste").getBoundingClientRect().top;
    const zellen = { oben: [], unten: [] };
    if (!fertig && gewaehlt >= 0 && gewaehlt < z.length && offen(gewaehlt)) {
      for (const i of nachbarn(gewaehlt)) {
        const r = feld.children[i]?.getBoundingClientRect();
        if (!r) continue;
        const mitte = (r.top + r.bottom) / 2;
        if (mitte < sichtbarOben) zellen.oben.push([i, r]);
        else if (mitte > sichtbarUnten) zellen.unten.push([i, r]);
      }
    }
    for (const seite of ["oben", "unten"]) {
      const liste = zellen[seite];
      band[seite].hidden = !liste.length;
      if (!liste.length) continue;
      const groesse = liste[0][1].width, hoehe = Math.round(groesse + 18);
      const top = seite === "oben" ? sichtbarOben : sichtbarUnten - hoehe;
      Object.assign(band[seite].style, { top: top + "px", height: hoehe + "px" });
      for (const [i, r] of liste) {
        const b = document.createElement("button");
        b.className = `zelle randzahl ${seite}`;
        b.dataset.i = i;
        b.textContent = wert(i);
        b.setAttribute("aria-label", `${wert(i)}, ${t(seite === "oben" ? "oberhalb" : "unterhalb")}`);
        Object.assign(b.style, { left: r.left + "px", width: r.width + "px", top: top + (hoehe - r.height) / 2 + (seite === "oben" ? 3 : -3) + "px" });
        rand.appendChild(b);
      }
    }
  }
  let randGeplant = false;
  function randBald() {
    if (randGeplant) return;
    randGeplant = true;
    requestAnimationFrame(() => { randGeplant = false; randzahlen(); });
  }

  function meldung(text) { $("meldung").textContent = text; }

  function tippZeigen() {
    if (fertig) return;
    const paare = allePaare();
    feld.querySelectorAll(".tipp").forEach((e) => e.classList.remove("tipp"));
    if (!paare.length) {
      const e = $("ergaenzen");
      e.classList.remove("betont"); void e.offsetWidth; e.classList.add("betont");
      meldung(t("keinPaar"));
      return;
    }
    tippNr = (tippNr + 1) % paare.length;
    const [a, b] = paare[tippNr];
    if (!feld.children[a] || !feld.children[b]) zeichnen();
    for (const i of [a, b]) {
      const e = feld.children[i];
      void e.offsetWidth; // Animation neu starten
      e.classList.add("tipp");
    }
    meldung(paare.length > 1 ? t("hinweisVon", tippNr + 1, paare.length) : t("einzigesPaar"));
    feld.children[a].scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function antippen(i) {
    if (fertig || !Number.isInteger(i) || i < 0 || i >= z.length || !offen(i)) return;
    if (gewaehlt >= z.length || (gewaehlt >= 0 && !offen(gewaehlt))) gewaehlt = -1;
    feld.querySelectorAll(".tipp").forEach((e) => e.classList.remove("tipp"));
    if (gewaehlt === -1) { gewaehlt = i; zeichnen(); return; }
    if (gewaehlt === i) { gewaehlt = -1; zeichnen(); return; }
    if (erlaubt(gewaehlt, i)) { streichen(gewaehlt, i); return; }
    // nicht erlaubt: kurz wackeln, neue Zahl wird gewählt
    const e = feld.children[i];
    e.classList.remove("falsch"); void e.offsetWidth; e.classList.add("falsch");
    meldung(passt(gewaehlt, i) ? t("keineNachbarn") : t("passtNicht"));
    feld.children[gewaehlt]?.classList.remove("gewaehlt");
    gewaehlt = i;
    e.classList.add("gewaehlt");
    randzahlen();
    // über das Randband getippt: dort ebenfalls wackeln
    const r = rand.querySelector(`.randzahl[data-i="${i}"]`);
    if (r) r.classList.add("falsch");
  }

  // ---------- Absicherung ----------
  // Jeder Fehler in einem Klick wird abgefangen: Spielstand prüfen, notfalls auf den letzten gültigen Schritt zurück.
  const zustandGueltig = () => Array.isArray(z) && z.length <= MAX_ZELLEN &&
    z.every((v) => Number.isInteger(v) && v !== 0 && v >= -9 && v <= 9);
  function reparieren(fehler) {
    console.error("Take Ten:", fehler);
    try {
      if (!zustandGueltig()) {
        let v;
        while ((v = verlauf.pop()) && !gueltigerText(v.z));
        if (v) { z = dekodieren(v.z); zuege = v.zuege; ergaenzt = v.ergaenzt; } else neuesSpiel(false);
      }
      gewaehlt = -1; tippNr = -1;
      zeichnen();
      jetztSpeichern();
      meldung(t("repariert"));
    } catch (e) {
      console.error("Take Ten: Reparatur fehlgeschlagen", e);
      $("meldung").textContent = t("fehler");
    }
  }
  const sicher = (fn) => (...args) => { try { fn(...args); } catch (e) { reparieren(e); } };
  window.addEventListener("error", (ev) => reparieren(ev.error || ev.message));

  // ---------- Ereignisse ----------
  feld.addEventListener("click", sicher((ev) => {
    const b = ev.target.closest(".zelle");
    if (b) antippen(+b.dataset.i);
  }));
  rand.addEventListener("click", sicher((ev) => {
    const b = ev.target.closest(".randzahl");
    if (b) antippen(+b.dataset.i);
  }));
  window.addEventListener("scroll", randBald, { passive: true });
  window.addEventListener("resize", randBald);
  $("rueckgaengig").addEventListener("click", sicher(rueckgaengig));
  $("hinweis").addEventListener("click", sicher(tippZeigen));
  $("ergaenzen").addEventListener("click", sicher(ergaenzen));
  $("neu").addEventListener("click", sicher(() => neuesSpiel()));
  $("nochmal").addEventListener("click", sicher(() => neuesSpiel(false)));
  document.addEventListener("keydown", sicher((ev) => {
    if (ev.repeat) return; // gedrückt gehaltene Taste nicht wiederholen
    if (!$("menue").hidden) { if (ev.key === "Escape") menueZu(); return; }
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "z") { ev.preventDefault(); rueckgaengig(); return; }
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const k = ev.key.toLowerCase();
    if (k === "h") tippZeigen();
    else if (k === "e") ergaenzen();
    else if (k === "n") neuesSpiel();
    else if (k === "escape") { gewaehlt = -1; zeichnen(); }
  }));

  // Zeit läuft nur, solange das Spiel sichtbar ist
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { uhrAus(); jetztSpeichern(); } else uhrAn();
  });
  window.addEventListener("pagehide", () => { uhrAus(); jetztSpeichern(); });

  try {
    if (!laden() || !zustandGueltig()) frischesSpiel();
    zeichnen();
  } catch (e) {
    // kaputter Spielstand: frisch beginnen statt weißer Seite
    console.error("Take Ten: Spielstand unlesbar", e);
    frischesSpiel();
    zeichnen();
  }
  uhrAn();

  // ---------- Offline ----------
  // Der Service Worker legt alle App-Dateien beim ersten Öffnen über https ab. Unter http (z. B. lokal getestet) erlauben
  // Browser keinen Service Worker, deshalb dort nur der Hinweis auf die öffentliche Adresse.
  const HTTPS_ADRESSE = "https://cyberbomme.github.io/taketen/";
  const DATEIEN = ["index.html", `app.js?v=${VERSION}`, `app.css?v=${VERSION}`, `texte.js?v=${VERSION}`, "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
  const offlineKnopf = $("offline");
  let offlineZustand = "nein", offlineInfo = null; // Info: [Schlüssel, ...Werte] oder null

  async function offlineBereit() {
    if (!("caches" in window)) return false;
    const name = (await caches.keys()).filter((n) => n.startsWith("taketen-")).sort().pop();
    if (!name) return false;
    const c = await caches.open(name);
    const da = await Promise.all(DATEIEN.map((d) => c.match(new URL(d, location.href).href)));
    return da.every(Boolean);
  }
  function offlineZeigen(zustand = offlineZustand, info = offlineInfo) {
    offlineZustand = zustand; offlineInfo = info;
    offlineKnopf.classList.toggle("bereit", zustand === "bereit");
    offlineKnopf.classList.toggle("laedt", zustand === "laedt");
    offlineKnopf.querySelector("span").textContent =
      t(zustand === "bereit" ? "offlineBereit" : zustand === "laedt" ? "offlineLaedt" : "offlineKnopf");
    const text = $("offline-text");
    if (info && info[0] === "offlineHttps") text.innerHTML = t("offlineHttps", HTTPS_ADRESSE); // eigener, fester Text
    else text.textContent = info ? t(...info) : t("offlineText");
  }
  async function offlineEinrichten(meldenWenn) {
    if (location.protocol !== "https:" || !("serviceWorker" in navigator)) {
      offlineZeigen("nein", meldenWenn ? ["offlineHttps"] : null);
      return;
    }
    try {
      offlineZeigen("laedt");
      await navigator.serviceWorker.register("sw.js");
      await navigator.serviceWorker.ready;
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      let ok = await offlineBereit();
      for (let n = 0; !ok && n < 10; n++) { await new Promise((r) => setTimeout(r, 500)); ok = await offlineBereit(); }
      offlineZeigen(ok ? "bereit" : "nein", meldenWenn ? [ok ? "offlineOk" : "offlineNichtFertig"] : null);
    } catch {
      offlineZeigen("nein", meldenWenn ? ["offlineVerboten"] : null);
    }
  }
  offlineKnopf.addEventListener("click", () => offlineEinrichten(true));
  offlineEinrichten(false);

  // ---------- Einstellungsmenü ----------
  const THEMEFARBE = { light: "#f4f1ea", dark: "#16181a" };
  function speichereEinstellungen() {
    try { localStorage.setItem(EINSTELLUNGEN, JSON.stringify(einstellungen)); } catch {}
  }
  function darstellungAnwenden() {
    const d = einstellungen.darstellung;
    if (d === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = d;
    // Farbe der Statusleiste: bei fester Wahl beide Einträge gleich, sonst nach System
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      const system = m.media.includes("dark") ? "dark" : "light";
      m.content = THEMEFARBE[d === "auto" ? system : d];
    });
  }
  function spracheAnwenden() {
    sprache = aktiveSprache();
    document.documentElement.lang = sprache;
    document.querySelectorAll("[data-t]").forEach((e) => { e.textContent = t(e.dataset.t); });
    document.querySelectorAll("[data-t-title]").forEach((e) => { e.title = t(e.dataset.tTitle); });
    document.querySelectorAll("[data-t-aria]").forEach((e) => { e.setAttribute("aria-label", t(e.dataset.tAria)); });
    $("version").textContent = t("version", VERSION);
    offlineZeigen();
    geloestTexte();
  }
  function auswahlZeigen() {
    for (const [id, wert] of [["darstellung", einstellungen.darstellung], ["sprache", einstellungen.sprache],
      ["modus", einstellungen.modus], ["diagonale", einstellungen.diagonale ? "an" : "aus"]])
      $(id).querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.wert === wert)));
  }
  function menueAuf() { auswahlZeigen(); $("menue").hidden = false; $("menue-zu").focus(); }
  function menueZu() { $("menue").hidden = true; $("menue-knopf").focus(); }

  $("menue-knopf").addEventListener("click", menueAuf);
  $("menue-zu").addEventListener("click", menueZu);
  $("menue").addEventListener("click", (ev) => { if (ev.target === $("menue")) menueZu(); });
  $("darstellung").addEventListener("click", sicher((ev) => {
    const b = ev.target.closest("button[data-wert]");
    if (!b) return;
    einstellungen.darstellung = b.dataset.wert;
    speichereEinstellungen(); darstellungAnwenden(); auswahlZeigen();
  }));
  $("sprache").addEventListener("click", sicher((ev) => {
    const b = ev.target.closest("button[data-wert]");
    if (!b) return;
    einstellungen.sprache = b.dataset.wert;
    speichereEinstellungen(); spracheAnwenden(); auswahlZeigen(); zeichnen();
  }));
  $("modus").addEventListener("click", sicher((ev) => {
    const b = ev.target.closest("button[data-wert]");
    if (!b || b.dataset.wert === einstellungen.modus) return;
    einstellungen.modus = b.dataset.wert;
    speichereEinstellungen(); auswahlZeigen();
    // noch nicht angefangen: Startfeld gleich austauschen, sonst gilt der Modus ab dem nächsten neuen Spiel
    if (!fertig && zuege + ergaenzt === 0) neuesSpiel(false);
  }));
  $("diagonale").addEventListener("click", sicher((ev) => {
    const b = ev.target.closest("button[data-wert]");
    if (!b) return;
    einstellungen.diagonale = b.dataset.wert === "an";
    speichereEinstellungen(); auswahlZeigen();
    // Regel gilt sofort; für die Bestzeit zählt das Spiel als Diagonal-Spiel, sobald sie einmal an war
    if (!fertig) spielDiagonale = zuege + ergaenzt === 0 ? einstellungen.diagonale : spielDiagonale || einstellungen.diagonale;
    speichern();
    gewaehlt = -1; tippNr = -1; zeichnen();
  }));
  // Systemsprache kann sich ändern, während die App offen ist
  window.addEventListener("languagechange", () => { if (einstellungen.sprache === "system") { spracheAnwenden(); zeichnen(); } });

  darstellungAnwenden();
  spracheAnwenden();
  zeichnen();

  window.__taketen = { get z() { return z; }, allePaare, erlaubt, streichen, ergaenzen }; // für Tests
})();
