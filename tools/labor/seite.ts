// Das HTML enthält fertige Tabellen für jeden Messpunkt. Auch offline braucht
// der Schieberegler nur zwischen ihnen zu wechseln und rechnet nichts aus.
export function seite(inhalt: string, stand: string, commit: string, anzahl: number, welten: number, zahlen: number) {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Balance-Labor · Die letzte Werkstatt</title>
<style>
:root { --tinte:#153638; --grau:#485e5c; --gruen:#12685b; --rost:#a24127; --linie:#d4dacf; --papier:#fffef9; --gold:#ffd08c }
* { box-sizing:border-box }
body { margin:0; color:var(--tinte); background:#f4f3eb; font:16px/1.5 system-ui,sans-serif; font-variant-numeric:tabular-nums }
h1,h2,h3,p,dl,dd { margin:0 }
:focus-visible { outline:3px solid #d86729; outline-offset:3px }
a { color:var(--gruen); text-underline-offset:.2em }
p { max-width:85ch; margin:.65em 0; color:var(--grau); text-wrap:pretty }
main,.kopf,nav,body>footer { max-width:1190px; margin:auto; padding-inline:clamp(16px,4vw,48px) }
body>header { background:linear-gradient(112deg,#112f32,#1a4945); color:white; border-top:4px solid #d09557 }
.kopf { display:flex; align-items:center; justify-content:space-between; gap:20px; padding-block:28px 20px }
.kopf small { font-size:.75rem; font-weight:700; color:var(--gold); letter-spacing:.2em; text-transform:uppercase }
.kopf p { margin:8px 0; color:#d5e5dd; font-size:.95rem }
.kopf svg { width:210px; height:144px; color:var(--gold) }
h1,h2,.quote,.vorschlag h3 { font-family:Georgia,"Liberation Serif",serif }
h1 { font-size:clamp(2.4rem,7vw,4.6rem); font-weight:500; line-height:1.04; letter-spacing:-.045em; margin:4px 0 12px }
nav { display:flex; flex-wrap:wrap; gap:0 24px; padding-bottom:8px }
nav a { font-size:.9rem; color:white; text-decoration:none; padding:10px 0; border-top:1px solid #70a59b }
nav a:hover { color:var(--gold); border-color:currentColor }
h2 { display:flex; gap:14px; align-items:baseline; margin:36px 0 18px; line-height:1.15; font-size:clamp(1.7rem,4vw,2.25rem); letter-spacing:-.03em; scroll-margin-top:12px }
h2 span { color:var(--rost); font:700 .93rem system-ui; letter-spacing:.07em }
.profile { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); margin:0 0 16px; background:var(--papier); border:1px solid var(--linie); border-radius:12px; overflow:hidden }
.profile article { padding:18px 16px; border-top:4px solid var(--gruen); border-left:1px solid var(--linie); font-size:.875rem; color:var(--grau) }
.profile article:first-child { border-left:none; border-top-color:#bd7943; background:#fcf5e4 }
.profile h3 { color:var(--tinte); font-size:1.07rem }
.quote { margin:12px 0 0; font-size:clamp(2.1rem,3.8vw,3rem); color:var(--gruen); font-weight:600; line-height:1.1; letter-spacing:-.05em }
.balken { background:#e2e8de; margin:10px 0 14px; border-radius:5px; overflow:hidden }
.balken div { height:6px; background:var(--gruen) }
.profile article:first-child .balken div { background:#b77532 }
dl>div { display:flex; justify-content:space-between; gap:.3em; border-bottom:1px solid var(--linie); padding:6px 0 }
dl>div:nth-last-child(-n+2) { display:block }
dl>div:last-child { border:0; padding-bottom:0 }
dd { color:var(--tinte); font-weight:650 }
details { border:1px solid var(--linie); border-radius:8px; padding:0 16px; background:var(--papier); margin-top:12px }
summary,.sprung { cursor:pointer; padding:14px 0; font-weight:650; color:var(--gruen) }
.sprung { display:flex; align-items:center; flex-wrap:wrap; gap:6px 14px }
select { min-width:0; max-width:100%; font:inherit; font-weight:500; border:1px solid var(--gruen); color:var(--tinte); border-radius:6px; padding:10px; background:var(--papier) }
.regler,.vorschlag { background:var(--papier); border:1px solid var(--linie); border-radius:12px; margin:22px 0; padding:clamp(12px,3vw,26px); scroll-margin-top:16px }
.regler header,.regler footer { display:flex; align-items:center; gap:10px; justify-content:space-between; flex-wrap:wrap }
.regler h3 { font:600 clamp(1rem,2.5vw,1.3rem) ui-monospace,monospace; overflow-wrap:anywhere; letter-spacing:-.03em }
.regler h3 span { color:var(--rost) }
.regler p { margin:18px 0 6px; color:var(--tinte) }
.regler footer { color:var(--grau); font-size:.9rem }
output,code { background:#e5eee5; border-radius:6px; color:var(--gruen); font:600 1rem ui-monospace,monospace; display:inline-block; padding:5px 10px; max-width:100%; overflow-wrap:anywhere }
code { font-size:.86rem; margin-bottom:4px }
.vorschlag h3 { font-size:1.55rem }
.leiste { padding:12px 25px 6px; background:#f8f6ed; border-radius:8px; margin:14px 0 }
input { accent-color:var(--gruen); margin:0; height:32px; width:100%; display:block; cursor:pointer }
.punkte { display:flex; justify-content:space-between; margin-inline:-16px }
button { border:0; border-radius:6px; padding:4px 0; background:none; cursor:pointer; color:var(--grau); font:inherit; font-size:.95rem; min-width:44px; min-height:40px }
button[aria-pressed=true] { color:white; background:var(--gruen); font-weight:bold }
button:hover { outline:1px solid var(--gruen) }
table { border-collapse:collapse; width:100%; font-size:.93rem; margin:14px 0; background:var(--papier) }
th,td { text-align:right; padding:10px 8px; overflow-wrap:anywhere; vertical-align:top; border-bottom:1px solid var(--linie) }
th:first-child,.funde th,.funde td,.liste th,.liste td { text-align:left }
thead th { color:var(--grau); font-size:.86rem; background:#edf0e7 }
tbody tr:hover { background:#fbf6e8 }
tbody tr:last-child>* { border-bottom:0 }
td small { display:block; font-size:.8rem; color:var(--grau); line-height:1.4; margin-top:4px }
.abweichung { color:var(--rost); font-weight:600 }
.messung table,.vorschlag table,.liste { table-layout:fixed }
.messung th:first-child,.vorschlag th:first-child { width:13% }
.liste th:first-child { width:26% }
.liste th:nth-child(2) { width:8% }
.liste th:nth-child(3) { width:13% }
.liste th:nth-child(4) { width:19% }
body>footer { padding-block:26px 52px; border-top:1px solid var(--linie); color:var(--grau); overflow-wrap:anywhere; font-size:.9rem }
@media (max-width:1000px) {
  .profile { grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); background:transparent; border:none; gap:12px }
  .profile article,.profile article:first-child { background:var(--papier); border-radius:8px; border-left:none }
  .viele { font-size:.8rem }
  .viele th,.viele td { padding:6px 3px }
}
@media (max-width:900px) {
  .kopf svg { width:125px; height:auto }
  table,tbody,tr,th,td { display:block }
  thead { display:none }
  tbody tr { padding:12px 8px; border-bottom:1px solid var(--linie) }
  .messung th:first-child,.vorschlag th:first-child,.liste th:first-child { width:auto }
  th,td,.viele th,.viele td { border:0; padding:3px 0 }
  tbody th { color:var(--gruen); margin-bottom:4px }
  td { display:grid; grid-template-columns:40% 1fr; gap:0 8px }
  td::before { content:attr(data-label); text-align:left; color:var(--grau) }
  td small { grid-column:2; margin-top:0 }
  .funde td { display:block }
  .funde td::before { display:none }
  .viele { font-size:.93rem }
}
@media (max-width:560px) {
  .kopf { padding-block:20px 10px }
  .kopf svg { display:none }
  .kopf p, nav a { font-size:.82rem }
  nav { gap:0 14px }
  nav a { padding-block:7px; border:0; text-decoration:underline }
  dl>div:nth-last-child(-n+2) { display:flex }
  .profile dd { text-align:right }
  .profile dl { clear:both }
  .profile h3 { float:left; line-height:35px }
  .profile .quote,.quote+div { text-align:right; margin:0 }
  .punkte button { font-size:.82rem; min-width:34px }
  .punkte { margin-inline:-9px }
  .leiste { padding-inline:13px }
  .messung tr,.vorschlag tr { padding-inline:0 }
  td small { grid-column:1/-1 }
}
@media print {
  .kopf svg,nav,.sprung,.leiste,.regler a { display:none }
  .regler,.vorschlag,.profile,tr { break-inside:avoid }
  body>header,.kopf p,.kopf small { background:white; color:black }
}
</style>
</head>
<body>
<header>
  <div class="kopf">
    <div><small>Die letzte Werkstatt</small><h1>Balance-Labor</h1>
      <p>${welten} Welten · ${zahlen} Zahlen · ${anzahl.toLocaleString("de-DE")} Läufe · Stand ${commit}</p>
    </div>
    <svg viewBox="0 0 210 144" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
      <g opacity=".6"><circle cx="105" cy="72" r="68" stroke-dasharray="1 5"/>
        <circle cx="105" cy="72" r="54"/><path d="M5 72H62M148 72H205M20 79H52M158 79H190M17 65H57M153 65H193"/>
      </g>
      <path d="M75 53L96 36H114L135 53V58H75ZM77 58L84 108H126L133 58M84 108L78 114V118H132V114L126 108M100 36C82 12 128 12 110 36M87 58L91 108M123 58L119 108"/>
      <path fill="currentColor" d="M105 99C87 95 108 81 104 70C106 71 124 98 105 99Z"/>
      <path d="M60 32V44M54 38H66M158 99V111M152 105H164M165 27V35M161 31H169M45 95V103M41 99H49"/>
    </svg>
  </div>
  <nav aria-label="Abschnitte"><a href="#heute">Spieler</a><a href="#zahlen">Regler</a><a href="#offen">Ohne Ausschlag</a><a href="#funde">Auffälligkeiten</a><a href="#ideen">Vorschläge</a></nav>
</header>
<main>${inhalt}</main>
<footer>${stand}</footer>
<script>
document.getElementById("auswahl")?.addEventListener("change", e => {
  if (e.target.value) location.hash = e.target.value;
  e.target.value = "";
});
for (const karte of document.querySelectorAll(".regler")) {
  const regler = karte.querySelector("input");
  const knoepfe = karte.querySelectorAll("button");
  const tafeln = karte.querySelectorAll(".messung");
  function zeige() {
    const pos = regler.valueAsNumber;
    knoepfe.forEach((knopf, i) => knopf.setAttribute("aria-pressed", i === pos));
    tafeln.forEach((tafel, i) => tafel.hidden = i !== pos);
    const wert = knoepfe[pos].textContent;
    karte.querySelector("output").value = wert;
    regler.setAttribute("aria-valuetext", wert);
  }
  regler.addEventListener("input", zeige);
  knoepfe.forEach((knopf, i) => knopf.addEventListener("click", () => { regler.value = i; zeige(); }));
  zeige();
}
</script>
</body>
</html>
`;
}
