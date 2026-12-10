// Hoki whakamuri kia anga whakamua
// Escolhe-se uma palavra → sai uma frase de uma das vozes do livro → o excerto completo aparece à direita,
// com a máscara do subcapítulo de onde vem (como os Stochastic Texts de Theo Lutz).
// O conteúdo (referências, excertos, máscaras, frases) está em js/data.js.

const $ = (id) => document.getElementById(id);

const el = {
  generator: $("generator"),
  about: $("about"),
  aboutLink: $("about-link"),
  words: $("words"),
  steps: $("steps"),
  continue: $("continue"),
  actions: $("actions"),
  excerpt: $("excerpt"),
  masks: $("masks"),
  line: $("line"),
};

// todas as palavras-chave, por ordem alfabética
const ALL_WORDS = [...new Set(Object.values(EXCERPTS).flatMap((e) => e.words))].sort();

// estado
let steps = [];        // o caminho: [{ word, quote }]
let used = new Set();  // frases que já saíram
let focus = -1;        // a frase cujo excerto está à direita
let finished = false;  // carregou-se em "End Path"


/* ---------- Ajudas ---------- */

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const capitalize = (s) => s[0].toUpperCase() + s.slice(1);
const randomItem = (list) => list[Math.floor(Math.random() * list.length)];
const unique = (list) => [...new Set(list)];
const excerptOf = (quote) => EXCERPTS[quote.excerpt];
const lastStep = () => steps[steps.length - 1];

const wordButton = (word, cls = "") =>
  `<li class="${cls}"><button type="button" data-word="${word}">${capitalize(word)}</button></li>`;


/* ---------- Páginas: Generator e About ---------- */

function showPage() {
  const isAbout = location.hash === "#about";
  el.generator.hidden = isAbout;
  el.about.hidden = !isAbout;
  if (isAbout) el.aboutLink.setAttribute("aria-current", "page");
  else el.aboutLink.removeAttribute("aria-current");
  drawLine();
}

// clicar em "about" com o About aberto volta ao Generator
el.aboutLink.addEventListener("click", (e) => {
  if (location.hash !== "#about") return;
  e.preventDefault();
  location.hash = "";
});

window.addEventListener("hashchange", () => {
  showPage();
  window.scrollTo(0, 0);
});


/* ---------- O caminho ---------- */

// uma frase para a palavra: de preferência nova e de uma voz que ainda não apareceu
function quoteFor(word) {
  const options = QUOTES.filter((q) => excerptOf(q).words.includes(word));
  const voices = new Set(steps.map((s) => s.quote.excerpt));
  const fresh = options.filter((q) => !used.has(q));
  const quote = randomItem(
    [fresh.filter((q) => !voices.has(q.excerpt)), fresh, options].find((list) => list.length)
  );
  used.add(quote);
  return quote;
}

// as palavras para continuar: as da voz da última frase que ainda não estão no caminho
function nextWords() {
  if (!steps.length || finished) return [];
  const chosen = steps.map((s) => s.word);
  return excerptOf(lastStep().quote).words.filter((w) => !chosen.includes(w));
}

function addWord(word) {
  if (finished) restart();
  steps.push({ word, quote: quoteFor(word) });
  focus = steps.length - 1;
  render();
}

// troca a última frase por outra da mesma palavra
function nextSentence() {
  const last = lastStep();
  const old = last.quote;
  used.delete(old);
  last.quote = quoteFor(last.word);
  used.add(old);
  focus = steps.length - 1;
  render();
}

function endPath() {
  finished = true;
  render();
}

function restart() {
  steps = [];
  used = new Set();
  focus = -1;
  finished = false;
}

function startAgain() {
  restart();
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function copyPath(button) {
  const text = steps
    .map((s) => `${capitalize(s.word)}\n“${s.quote.text}”\n— ${excerptOf(s.quote).author}`)
    .join("\n\n");
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
  } catch {
    button.textContent = "Select the text to copy";
  }
  setTimeout(() => (button.textContent = "Copy Path"), 2000);
}


/* ---------- Desenhar ---------- */

function render() {
  renderWords();
  renderPath();
  renderExcerpt();
  renderMasks();
  drawLine();
}

// coluna 1: as palavras escolhidas no topo (laranja); das outras, ficam acinzentadas
// as que não servem para continuar (se não houver nenhuma para continuar, nenhuma fica)
function renderWords() {
  const chosen = unique(steps.map((s) => s.word));
  const next = nextWords();
  const isDim = (w) => next.length > 0 && !next.includes(w);
  el.words.innerHTML =
    chosen.map((w) => wordButton(w, "chosen")).join("") +
    ALL_WORDS.filter((w) => !chosen.includes(w)).map((w) => wordButton(w, isDim(w) ? "dim" : "")).join("");
}

// coluna 2: as frases do caminho, as palavras para continuar e os botões
function renderPath() {
  el.steps.innerHTML = steps.map((s, i) => `
    <li>
      <button type="button" class="sentence" data-step="${i}" aria-pressed="${i === focus}">
        <span class="quote">“${escapeHtml(s.quote.text)}”</span>
        <span class="who">${escapeHtml(excerptOf(s.quote).author)}</span>
      </button>
    </li>`).join("");

  const next = nextWords();
  el.continue.hidden = next.length === 0;
  el.continue.innerHTML = `
    <p class="label">Continue with a word from this voice</p>
    <ul>${next.map((w) => wordButton(w)).join("")}</ul>`;

  el.actions.hidden = steps.length === 0;
  el.actions.innerHTML = finished
    ? `<button type="button" data-action="copy">Copy Path</button>
       <button type="button" data-action="restart">Start Again</button>`
    : `<button type="button" data-action="next">Next Sentence</button>
       <button type="button" data-action="end">End Path</button>`;
}

// coluna da direita: o excerto da frase escolhida, ou as referências no fim
function renderExcerpt() {
  el.excerpt.hidden = steps.length === 0;
  if (!steps.length) return;

  if (finished) {
    const refs = unique(steps.map((s) => excerptOf(s.quote).ref)).sort((a, b) => a - b);
    el.excerpt.innerHTML = `
      <h2>The voices behind your path</h2>
      <ol class="refs">
        ${refs.map((n) => `<li><span>[${n}]</span><span>${REFERENCES[n - 1]}</span></li>`).join("")}
      </ol>`;
  } else {
    const quote = steps[focus].quote;
    const excerpt = excerptOf(quote);
    let text = escapeHtml(excerpt.text);
    for (const part of quote.highlight) {
      text = text.replace(escapeHtml(part), `<mark>${escapeHtml(part)}</mark>`);
    }
    el.excerpt.innerHTML = `
      <p>${text}</p>
      <span class="ref">${escapeHtml(excerpt.author)} [${excerpt.ref}], ${escapeHtml(excerpt.pages)}</span>`;
  }

  // repete a animação de entrada
  el.excerpt.style.animation = "none";
  el.excerpt.offsetHeight;
  el.excerpt.style.animation = "";
}

// coluna da direita, em baixo: a máscara do subcapítulo da frase escolhida; no fim, as de todo o caminho
function renderMasks() {
  const shown = finished ? steps : steps.slice(focus, focus + 1);
  el.masks.innerHTML = unique(shown.map((s) => CHAPTER_OF[s.quote.excerpt]))
    .map((c) => `<img src="images/masks/${c.mask}.svg" alt="">`)
    .join("");
}


/* ---------- A linha laranja: liga a frase escolhida ao excerto ---------- */

function drawLine() {
  const path = el.line.querySelector("path");
  const sentence = el.steps.querySelector(`[data-step="${focus}"] .quote`);
  const lineHidden = getComputedStyle(el.line).display === "none"; // no telemóvel não há linha

  if (el.generator.hidden || finished || !sentence || lineHidden) {
    path.setAttribute("d", "");
    return;
  }

  const box = el.generator.getBoundingClientRect();
  const from = sentence.getBoundingClientRect();
  const to = el.excerpt.getBoundingClientRect();
  const column = sentence.closest(".path").getBoundingClientRect();

  // as distâncias crescem e encolhem com o tamanho da letra (24 px no desenho)
  const k = parseFloat(getComputedStyle(el.excerpt).fontSize) / 24;

  // começa ao lado da última linha da frase e acaba ao lado da primeira linha do excerto
  const x0 = column.right - box.left + 24 * k;
  const y0 = from.bottom - box.top - 14 * k;
  const x1 = to.left - box.left - 30 * k;
  const y1 = to.top - box.top + 46 * k;
  const xm = x0 + (x1 - x0) * 0.47;
  const dy = y1 - y0;

  // em escada quando a frase está mais abaixo; quase direita quando estão à mesma altura
  const corners = Math.abs(dy) < 70 * k
    ? [[x0, y0], [xm, y0 + dy * 0.4 + 6 * k], [x1, y1]]
    : [[x0, y0], [xm, y0 + Math.sign(dy) * 0.06 * (x1 - x0)], [xm + 4, y1 - 0.12 * dy], [x1, y1]];

  path.setAttribute("d", handDrawn(corners));
}

// passa por cada canto com um pequeno tremor, para parecer desenhado à mão
function handDrawn(corners) {
  const points = [];
  let n = 0;
  for (let c = 0; c < corners.length - 1; c++) {
    const [ax, ay] = corners[c];
    const [bx, by] = corners[c + 1];
    const across = Math.abs(bx - ax) > Math.abs(by - ay); // segmento mais horizontal?
    const count = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 28));
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const shake = Math.sin(n++ * 12.9898 + focus * 78.233) * 2.2;
      points.push([ax + (bx - ax) * t + (across ? 0 : shake), ay + (by - ay) * t + (across ? shake : 0)]);
    }
  }
  points.push(corners[corners.length - 1]);
  return "M" + points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L");
}


/* ---------- Cliques ---------- */

el.generator.addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  const { word, step, action } = button.dataset;

  if (word) return addWord(word);

  if (step && !finished) {
    focus = Number(step);
    return render();
  }

  if (action === "next") return nextSentence();
  if (action === "end") return endPath();
  if (action === "copy") return copyPath(button);
  if (action === "restart") return startAgain();
});

window.addEventListener("resize", drawLine);
document.fonts.ready.then(drawLine);

showPage();
render();
