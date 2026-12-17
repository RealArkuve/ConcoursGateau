(() => {
  const app = document.querySelector("#app");
  const announcement = document.querySelector("#announcement");
  const params = new URLSearchParams(location.search);
  const managing = params.has("animation");
  const code = (params.get("manche") || "").trim().toUpperCase();
  const validCode = /^[A-Z2-9]{6}$/;
  const stateLabels = { draft: "En attente", open: "Votes ouverts", closed: "Résultats" };
  const paths = {
    cake: '<path d="M4 15h16v5H4zM4 15c2 0 2 2 4 2s2-2 4-2 2 2 4 2 2-2 4-2M6 15v-4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4M12 9V6m0-3c1.2 1.3 1.3 2.2 0 3-1.2-.6-1.2-1.8 0-3ZM2 20h20"/>',
    whisk: '<path d="m9 15-5 5a1.4 1.4 0 0 1-2-2l5-5m1 1c-2-2-1-5 1-7 3-3 8-5 10-3s0 7-3 10c-2 2-5 3-7 1Zm0 0c0-2 1-4 3-6s5-5 7-5m-10 11c2 0 4-1 6-3s4-5 4-8"/>',
    pan: '<path d="M5 10h14l-2 7a2 2 0 0 1-2 1.5H9A2 2 0 0 1 7 17l-2-7Zm-2-2h18v2H3zm6 5 .6 3M12 13v3m3-3-.6 3"/>',
    chef: '<path d="M6 17v-4a3.7 3.7 0 0 1 .8-7.3 5.4 5.4 0 0 1 10.4 0A3.7 3.7 0 0 1 18 13v4M6 17h12v3H6zm4-3v-2m4 2v-2"/>',
    oven: '<rect x="3" y="3" width="18" height="17" rx="2"/><path d="M3 8h18M6 20v1m12-1v1M6.5 5.5h.2m3 0h.2m3 0h.2M9 10.5h6"/><rect class="oven-window" x="6" y="12.5" width="12" height="4.5" rx="1"/><path class="oven-heat" d="M8.5 15.4h7"/>',
    sparkle: '<path d="M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Z"/>',
    ticket: '<path d="M3 7h18v3a2 2 0 1 0 0 4v3H3v-3a2 2 0 1 0 0-4V7Zm12 0v2m0 3v1m0 2v2"/>',
    heart: '<path d="M20.8 9a4.4 4.4 0 0 0-8.8 0 4.4 4.4 0 0 0-8.8 0c0 4.5 8.8 9.7 8.8 9.7s8.8-5.2 8.8-9.7Z"/>',
    trophy: '<path d="M8 4h8v7a4 4 0 0 1-8 0V4ZM8 6H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 3v5m-4 0h8"/>',
    link: '<path d="m9 15 6-6m-4-3 2-2a4 4 0 0 1 6 6l-2 2m-4 6-2 2a4 4 0 0 1-6-6l2-2"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
  };
  let busy = false;
  let reading = false;
  let revision = 0;
  let current;
  let revealTimer;

  const escape = value => String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
  const svg = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
  const icon = (name, extra = "") => `<span class="icon ${extra}" aria-hidden="true">${svg(name)}</span>`;
  const utensils = ["whisk", "pan", "chef", "oven"];
  const revealTiming = { sync: 4500, countdown: 3000, criterion: 1600, totals: 3600 };
  const failure = '<p class="error" role="alert" data-error hidden></p>';
  const demoNote = contest.demo ? '<p class="demo-note">Mode démo · les manches et les votes restent dans ce navigateur.</p>' : "";
  const ballots = n => `${n} ${n === 1 ? "bulletin" : "bulletins"}`;
  const voices = n => `${n} voix`;
  const roundUrl = (value, admin = false) => `?${admin ? "animation&" : ""}manche=${encodeURIComponent(value)}`;
  const prettyError = error => {
    if (error.code === "42501") return "Ce compte n’a pas accès à l’espace animation.";
    if (error.status === 429) return "Trop de connexions en même temps. Réessayez dans un instant.";
    if (error.message === "Invalid login credentials") return "Adresse e-mail ou mot de passe incorrect.";
    if (!error.message || /fetch|network|importing|load failed/i.test(error.message)) return "Connexion indisponible. Réessayez dans un instant.";
    return error.message;
  };

  function setError(element, error) {
    element.textContent = error ? prettyError(error) : "";
    element.hidden = !error;
  }

  function action(button, errorElement, work) {
    return async event => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      revision++;
      button.disabled = true;
      setError(errorElement, null);
      try {
        await work();
      } catch (error) {
        setError(errorElement, error);
      } finally {
        busy = false;
        button.disabled = false;
      }
    };
  }

  function home() {
    app.innerHTML = `
      <section class="hero" aria-labelledby="title">
        <div class="hero-copy">
          <span class="hero-label">${icon("sparkle")} Le concours de l’équipe Q560</span>
          <h1 id="title">À vos parts,<br><em>prêts, votez !</em></h1>
          <p>Goûtez les gâteaux en lice et choisissez votre préféré pour chaque critère. Le classement s’affiche à la fin de la manche.</p>
          <div class="kitchen-stamps" aria-hidden="true">${utensils.map(name => icon(name)).join("")}</div>
        </div>
        <div class="hero-photo" aria-hidden="true"></div>
      </section>
      <div class="home-grid">
        <section class="panel join" aria-labelledby="join-title">
          <div class="panel-heading">
            ${icon("pan", "tile")}
            <div><h2 id="join-title">Rejoindre une manche</h2><p>Entrez le code donné par le Pôle animation.</p></div>
          </div>
          <form id="join-form">
            <label for="join-code">Code de la manche</label>
            <div class="join-row">
              <input id="join-code" name="code" required maxlength="6" pattern="[A-Za-z2-9]{6}" placeholder="ABC234" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${escape(validCode.test(code) ? code : "")}">
              <button class="button primary">${icon("oven", "join-oven")}Rejoindre</button>
            </div>
            ${failure}
          </form>
        </section>
        <section class="panel guide" aria-labelledby="guide-title">
          <h2 id="guide-title">Comment ça marche ?</h2>
          <ul>
            <li>${icon("ticket")} Rejoignez la manche avec son code.</li>
            <li>${icon("heart")} Choisissez votre gâteau préféré pour chaque critère.</li>
            <li>${icon("trophy")} Découvrez le classement à la clôture.</li>
          </ul>
        </section>
      </div>
      ${contest.demo ? '<p class="demo-note">Mode démo · <a class="text-button" href="?manche=GATEAU">Essayer une manche</a></p>' : ""}`;
    const form = app.querySelector("#join-form");
    const input = form.elements.code;
    const error = form.querySelector("[data-error]");
    if (code) setError(error, new Error("Cette manche est introuvable. Vérifiez le code."));
    input.addEventListener("input", () => {
      input.value = input.value.toUpperCase().replace(/[^A-Z2-9]/g, "");
      setError(error, null);
    });
    form.addEventListener("submit", action(form.querySelector("button"), error, async () => {
      if (!await contest.get(input.value)) throw new Error("Cette manche est introuvable. Vérifiez le code.");
      location.assign(roundUrl(input.value));
    }));
  }

  function login() {
    app.innerHTML = `<div class="inner">
      <a class="back" href="./index.html">Retour à l’accueil</a>
      <h1 class="plain-title">Pôle animation</h1>
      <section class="panel space">
        <div class="section-intro"><h2>Connexion</h2><p>Utilisez votre compte animation pour gérer les manches.</p></div>
        <form class="stack" id="login">
          <div><label for="email">Adresse e-mail</label><input id="email" name="email" type="email" autocomplete="username" required></div>
          <div><label for="password">Mot de passe</label><input id="password" name="password" type="password" autocomplete="current-password" required></div>
          <button class="button primary">Se connecter</button>${failure}
        </form>
      </section>
    </div>`;
    const form = app.querySelector("#login");
    form.addEventListener("submit", action(form.querySelector("button"), form.querySelector("[data-error]"), async () => {
      await contest.login(form.elements.email.value.trim(), form.elements.password.value);
      location.reload();
    }));
  }

  async function dashboard() {
    const rounds = await contest.list();
    app.innerHTML = `<div class="inner">
      <a class="back" href="./index.html">Retour à l’accueil</a>
      <div class="actions actions-spread"><h1 class="plain-title">Pôle animation</h1>
      ${contest.demo ? "" : '<button class="button outline" id="logout">Se déconnecter</button>'}</div>
      ${demoNote}
      <section class="panel space">
        <div class="section-intro"><h2>Nouvelle manche</h2><p>Ajoutez les gâteaux en lice, puis ouvrez les votes quand tout le monde est prêt.</p></div>
        <form class="stack" id="create">
          <div><label for="round-title">Nom de la manche</label><input id="round-title" name="title" maxlength="80" placeholder="Ex. La manche de novembre" required></div>
          <div><label for="cakes">Gâteaux en lice</label><textarea id="cakes" name="cakes" rows="4" maxlength="1500" aria-describedby="cakes-hint" placeholder="Fondant chocolat&#10;Tarte citron meringuée&#10;Framboisier" required></textarea><p id="cakes-hint" class="hint">Un gâteau par ligne, de 2 à 20.</p></div>
          <button class="button primary">Créer la manche</button>${failure}
        </form>
      </section>
      <section class="panel space">
        <div class="section-intro"><h2>Manches</h2></div>
        ${rounds.length ? `<ul class="session-list">${rounds.map(round =>
          `<li><a href="${roundUrl(round.code, true)}">${escape(round.title)}<span>${stateLabels[round.status]}</span></a></li>`).join("")}</ul>`
          : "<p>Aucune manche créée.</p>"}
        ${contest.demo ? '<p class="hint"><button class="text-button" type="button" id="reset">Réinitialiser la manche de démonstration</button></p>' : ""}
        <p class="error" role="alert" id="dashboard-error" hidden></p>
      </section>
    </div>`;
    const form = app.querySelector("#create");
    form.addEventListener("submit", action(form.querySelector("button"), form.querySelector("[data-error]"), async () => {
      const title = form.elements.title.value.trim();
      const cakes = form.elements.cakes.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      if (!title) throw new Error("Donnez un nom à la manche.");
      if (cakes.length < 2 || cakes.length > 20 || cakes.some(name => name.length > 70)) {
        throw new Error("Ajoutez de 2 à 20 gâteaux, avec 70 caractères maximum par nom.");
      }
      if (new Set(cakes.map(name => name.toLocaleLowerCase("fr"))).size !== cakes.length) {
        throw new Error("Donnez un nom différent à chaque gâteau.");
      }
      location.assign(roundUrl(await contest.create(title, cakes), true));
    }));
    const error = app.querySelector("#dashboard-error");
    const logout = app.querySelector("#logout");
    logout?.addEventListener("click", action(logout, error, async () => {
      await contest.logout();
      location.assign("?animation");
    }));
    const reset = app.querySelector("#reset");
    reset?.addEventListener("click", action(reset, error, async () => {
      if (confirm("Remettre la manche de démonstration à zéro ?")) {
        await contest.resetSample();
        await dashboard();
        app.querySelector("#reset").focus();
        announcement.textContent = "Manche de démonstration réinitialisée.";
      }
    }));
  }

  function results(round) {
    if (!round.total) return `<section class="panel space" aria-labelledby="result-title">
      <h2 id="result-title">Aucun bulletin enregistré</h2>
    </section>`;

    const scores = round.cakes.map((name, i) => {
      const points = round.scores[i];
      return { name, points, sum: points.reduce((sum, score) => sum + score, 0) };
    });
    const best = Math.max(...scores.map(score => score.sum));
    const leaders = scores.filter(score => score.sum === best);
    const title = leaders.length > 1 ? "Première place ex æquo" : "Le gâteau gagnant";

    return `<section class="panel space results-panel" aria-labelledby="result-title">
      <h2 id="result-title">Dépouillement</h2>
      <div class="result-countdown" id="result-countdown" role="status" hidden>
        <p data-countdown-label>Les résultats vont commencer…</p>
        <strong data-countdown-number hidden></strong>
      </div>
      <div class="winner-reveal" id="winner-reveal" hidden>
        <div class="confetti" aria-hidden="true" hidden>${Array.from({ length: 24 }, (_, i) =>
          `<i style="--left:${4 + (i * 17) % 93}%;--drift:${(i * 13) % 59 - 29}px;--delay:${(i * 31) % 310}ms"></i>`).join("")}</div>
        <div class="panel-heading">${icon("trophy", "tile")}<div>
          <h3>${title}</h3>
          <p><strong>${leaders.map(item => escape(item.name)).join(" · ")}</strong> · ${voices(best)}</p>
        </div></div>
      </div>
      <div class="space" id="criterion-reveal" hidden>
        <h3>Classement par critère</h3>
        <div class="criterion-reveals">${criteria.map((criterion, i) => {
          const ranked = [...scores].sort((a, b) => b.points[i] - a.points[i]);
          const bestPoints = ranked[0].points[i];
          const favourites = ranked.filter(item => item.points[i] === bestPoints);
          let rank = 0;
          return `<article class="criterion-result" data-criterion-result hidden>
            <h4>${criterion}</h4>
            <p><strong>${favourites.map(item => escape(item.name)).join(" · ")}</strong> · ${voices(bestPoints)}</p>
            <details><summary>Voir le classement</summary>
              <ol>${ranked.map((item, index) => {
                if (!index || item.points[i] !== ranked[index - 1].points[i]) rank = index + 1;
                return `<li value="${rank}">${escape(item.name)} · ${voices(item.points[i])}</li>`;
              }).join("")}</ol>
            </details>
          </article>`;
        }).join("")}</div>
      </div>
      <div class="space" id="total-reveal" hidden>
        <h3>Scores totaux</h3>
        <p class="hint">${ballots(round.total)}. Chaque score additionne les voix des quatre critères.</p>
        <ul class="rankings totals-list">${scores.map(item => {
          const share = 100 * item.sum / (round.total * criteria.length);
          return `<li class="rank" data-score="${item.sum}"><span class="rank-position" hidden></span><strong>${escape(item.name)}</strong>
            <span class="overall-votes">${voices(item.sum)}</span>
            <div class="bar" aria-hidden="true"><span style="width:${share}%"></span></div></li>`;
        }).join("")}</ul>
      </div>
    </section>`;
  }

  function revealResults(round, justClosed) {
    const countdown = app.querySelector("#result-countdown");
    const label = countdown.querySelector("[data-countdown-label]");
    const number = countdown.querySelector("[data-countdown-number]");
    const criterionSection = app.querySelector("#criterion-reveal");
    const cards = [...criterionSection.querySelectorAll("[data-criterion-result]")];
    const totals = app.querySelector("#total-reveal");
    const winner = app.querySelector("#winner-reveal");
    const liveMessage = app.querySelector("#reveal-announcement");
    const starts = Number.isFinite(round.closedAt)
      ? round.closedAt + revealTiming.sync
      : justClosed && round.closedAt === undefined ? contest.now() : -Infinity;
    const totalsAt = revealTiming.countdown + cards.length * revealTiming.criterion;
    const winnerAt = totalsAt + revealTiming.totals;
    let furthest = -Infinity;

    function tick() {
      // Recalibrating the server clock must never rewind a visible stage.
      furthest = Math.max(furthest, contest.now() - starts);
      countdown.hidden = furthest >= revealTiming.countdown;
      if (!countdown.hidden && furthest >= 0) {
        const remaining = String(Math.ceil((revealTiming.countdown - furthest) / 1000));
        if (number.textContent !== remaining) {
          label.textContent = "Résultats dans";
          number.hidden = false;
          number.textContent = remaining;
        }
      }
      const visibleCards = Math.floor((furthest - revealTiming.countdown) / revealTiming.criterion) + 1;
      if (visibleCards > 0) criterionSection.hidden = false;
      cards.forEach((card, i) => {
        if (i < visibleCards && card.hidden) {
          card.hidden = false;
          liveMessage.textContent = `${card.querySelector("h4").textContent}. ${card.querySelector("p").textContent}`;
        }
      });
      if (furthest >= totalsAt && totals.hidden) {
        totals.hidden = false;
        liveMessage.textContent = "Scores totaux disponibles.";
      }
      if (furthest >= winnerAt) {
        const list = totals.querySelector(".totals-list");
        const sorted = [...list.children].sort((a, b) => Number(b.dataset.score) - Number(a.dataset.score));
        let rank = 0;
        sorted.forEach((item, index) => {
          if (!index || item.dataset.score !== sorted[index - 1].dataset.score) rank = index + 1;
          const position = item.querySelector(".rank-position");
          position.textContent = rank;
          position.setAttribute("aria-label", `Place ${rank}`);
          position.hidden = false;
          item.classList.toggle("lead", rank === 1);
        });
        list.append(...sorted);
        list.classList.add("is-ranked");
        winner.hidden = false;
        if (furthest - winnerAt < 1200) winner.querySelector(".confetti").hidden = false;
        liveMessage.textContent = winner.querySelector(".panel-heading").textContent.trim();
        return;
      }
      revealTimer = setTimeout(tick, 100);
    }

    tick();
  }

  function votePanel(round) {
    if (round.status === "draft") return `<section class="panel space"><h2>En attente de l’ouverture</h2><p>Vous pouvez garder cet écran ouvert. Les choix s’afficheront dès l’ouverture des votes.</p></section>`;
    if (round.voted) return `<section class="panel space"><div class="panel-heading">${icon("check", "tile")}<div><h2>Bulletin enregistré !</h2><p>Le classement s’affichera ici à la clôture.</p></div></div></section>`;
    return `<section class="panel space">
      <div class="section-intro"><h2>Votez par critère</h2><p>Pour chaque critère, choisissez le gâteau que vous avez préféré. Vous pouvez choisir le même gâteau plusieurs fois.</p></div>
      <form class="stack" id="vote-form">
        <div class="ballot-criteria">${criteria.map((criterion, criterionIndex) => {
          const group = `criterion-${criterionIndex}`;
          return `<fieldset class="criterion">
            <legend>${criterion}</legend>
            <div class="cake-options">${round.cakes.map((name, cakeIndex) => {
              const number = cakeIndex + 1;
              return `<div class="cake-option">
                <input class="sr-only" id="${group}-${number}" name="${group}" value="${number}" type="radio" required>
                <label for="${group}-${number}"><span aria-hidden="true">${number}</span>${escape(name)}</label>
              </div>`;
            }).join("")}</div>
          </fieldset>`;
        }).join("")}
        </div>
        <button class="button primary">Envoyer mon bulletin</button>${failure}
      </form></section>`;
  }

  function controlPanel(round, share) {
    const next = round.status === "draft" ? "open" : "closed";
    return `<section class="panel space">
      <div class="section-intro"><h2>Partager la manche</h2><p>Affichez ce code ou envoyez le lien aux participants.</p></div>
      <div class="actions actions-spread">
        <strong class="session-code" aria-label="Code de la manche">${escape(round.code)}</strong>
        <div class="actions"><button class="button outline" id="copy">${icon("link")} Copier le lien</button><a class="button outline" href="${roundUrl(round.code)}" target="_blank" rel="noopener">Vue participants</a></div>
      </div>
      <label class="hint" id="share-fallback" hidden>Lien à copier <input aria-label="Lien de la manche" readonly value="${escape(share)}"></label>
      <p class="hint" id="copy-status" role="status"></p>
    </section>
    <section class="panel space">
      <div class="section-intro"><h2>${round.status === "closed" ? "Manche terminée" : "Ouvrir et fermer les votes"}</h2><p id="tally">${ballots(round.total)} ${round.total === 1 ? "enregistré" : "enregistrés"}</p></div>
      ${round.status === "closed" ? "" : `<button class="button primary" id="change" data-next="${next}">${next === "open" ? "Ouvrir les votes" : "Clôturer et afficher les résultats"}</button>`}
      ${failure}
    </section>
    ${round.status === "closed" ? "" : `<section class="panel space"><div class="section-intro"><h2>Gâteaux en lice</h2></div>
      <ol class="session-list">${round.cakes.map(name => `<li>${escape(name)}</li>`).join("")}</ol></section>`}`;
  }

  function showRound(round, justClosed = false) {
    clearTimeout(revealTimer);
    const share = new URL(roundUrl(round.code), location.href).href;
    app.innerHTML = `<div class="inner">
      <a class="back" href="${managing ? "?animation" : "./index.html"}">${managing ? "Retour au Pôle animation" : "Retour à l’accueil"}</a>
      <section class="round-header">
        <span class="state">${stateLabels[round.status]}</span>
        <h1>${escape(round.title)}</h1>
        <p>Manche ${escape(round.code)} · Équipe Q560</p>
      </section>
      ${demoNote}
      ${round.status === "closed" ? results(round) : ""}
      ${managing ? controlPanel(round, share) : ""}
      ${round.status !== "closed" && !managing ? votePanel(round) : ""}
      <p class="sr-only" id="reveal-announcement" role="status"></p>
      <p class="error" role="alert" id="sync-error" hidden></p>
    </div>`;
    if (round.status === "closed" && round.total) revealResults(round, justClosed);
    const voteForm = app.querySelector("#vote-form");
    voteForm?.addEventListener("submit", action(voteForm.querySelector("button"), voteForm.querySelector("[data-error]"), async () => {
      const choices = criteria.map((_, index) => Number(voteForm.elements[`criterion-${index}`].value));
      await contest.vote(code, choices);
      // Keep the confirmed state even if the immediate refresh fails.
      current = { ...round, voted: true };
      showRound(current);
      focusMain("Bulletin enregistré.");
    }));
    const change = app.querySelector("#change");
    change?.addEventListener("click", action(change, change.parentElement.querySelector("[data-error]"), async () => {
      const next = change.dataset.next;
      if (next === "closed" && !confirm("Clôturer la manche et révéler les résultats à tous les participants ?")) return;
      await contest.transition(code, next);
      const updated = await contest.get(code, true);
      if (updated) {
        current = updated;
        showRound(updated, next === "closed");
        focusMain(next === "open" ? "Votes ouverts." : updated.total ? "Dépouillement en cours." : "Aucun bulletin enregistré.");
      }
    }));
    app.querySelector("#copy")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(share);
        app.querySelector("#copy-status").textContent = "Lien copié.";
      } catch {
        const fallback = app.querySelector("#share-fallback");
        fallback.hidden = false;
        fallback.querySelector("input").select();
      }
    });
  }

  function focusMain(message) {
    announcement.textContent = message;
    app.focus({ preventScroll: true });
  }

  async function refresh() {
    if (reading || busy) return;
    reading = true;
    const readRevision = revision;
    try {
      const round = await contest.get(code, managing);
      if (readRevision !== revision || busy || !round) return;
      setError(app.querySelector("#sync-error"), null);
      if (JSON.stringify(round) === JSON.stringify(current)) return;
      const previous = current;
      current = round;
      if (managing && previous.status === round.status && previous.total !== round.total) {
        app.querySelector("#tally").textContent = `${ballots(round.total)} ${round.total === 1 ? "enregistré" : "enregistrés"}`;
      } else {
        const hadFocus = app.contains(document.activeElement);
        showRound(round, previous.status !== "closed" && round.status === "closed");
        const message = round.status !== previous.status ? stateLabels[round.status] : "Manche actualisée.";
        if (hadFocus) focusMain(message);
        else announcement.textContent = message;
      }
    } catch {
      setError(app.querySelector("#sync-error"), new Error("Connexion interrompue. L’actualisation reprendra automatiquement."));
    } finally {
      reading = false;
    }
  }

  async function start() {
    document.querySelectorAll("[data-icon]").forEach(element => {
      element.setAttribute("aria-hidden", "true");
      element.innerHTML = svg(element.dataset.icon);
    });
    if (!managing && !code) return home();
    app.innerHTML = `<div class="inner"><div class="panel oven-loader heating" role="status">
      <div class="oven-illustration" aria-hidden="true">
        <div class="heat-lines"><i></i><i></i><i></i></div>
        ${icon("oven")}
      </div>
      <p>Le four préchauffe…</p>
      <p class="hint">Chargement de la page</p>
    </div></div>`;
    try {
      if (managing && !await contest.admin()) return login();
      if (!code) return await dashboard();
      current = validCode.test(code) ? await contest.get(code, managing) : null;
      if (!current && !managing) return home();
      if (!current) throw new Error("Cette manche est introuvable.");
      showRound(current);
      setInterval(refresh, 2500);
      window.addEventListener("storage", refresh);
      window.addEventListener("focus", refresh);
    } catch (error) {
      app.innerHTML = `<div class="inner"><a class="back" href="${managing ? "?animation" : "./index.html"}">Retour</a>
        <section class="panel"><h1>Chargement impossible</h1>${failure}
        <button class="button outline space" id="retry">Réessayer</button></section></div>`;
      setError(app.querySelector("[data-error]"), error);
      app.querySelector("#retry").addEventListener("click", start);
    }
  }

  start();
})();
