const criteria = Object.freeze(["Aspect visuel", "Texture", "Goût", "Toppings"]);

const contest = (() => {
  const { supabaseUrl, supabasePublishableKey } = window.CONCOURS_Q560;
  const demo = !supabaseUrl && !supabasePublishableKey;
  const storeKey = "concours-q560-rounds-v2";
  const voterKey = "concours-q560-voter-v1";
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const sample = {
    code: "GATEAU",
    title: "La manche de démonstration",
    status: "open",
    cakes: ["Fondant chocolat", "Tarte citron meringuée", "Framboisier"],
    votes: {
      sample1: [3, 1, 1, 3],
      sample2: [3, 1, 2, 3],
      sample3: [2, 3, 1, 3],
      sample4: [2, 1, 1, 3],
    },
  };
  let clientPromise;
  let voterPromise;
  let serverOffset;

  function localIdentity() {
    const existing = localStorage.getItem(voterKey);
    if (existing) return existing;
    const id = crypto.getRandomValues(new Uint32Array(4)).join("-");
    localStorage.setItem(voterKey, id);
    return id;
  }

  function localRounds() {
    return JSON.parse(localStorage.getItem(storeKey)) || { GATEAU: sample };
  }

  function writeLocal(change) {
    const write = () => {
      const rounds = localRounds();
      const result = change(rounds);
      localStorage.setItem(storeKey, JSON.stringify(rounds));
      return result;
    };
    return navigator.locks ? navigator.locks.request(storeKey, write) : write();
  }

  function localView(round, admin) {
    if (!round) return null;
    const { title, status, code, cakes, votes } = round;
    const ballots = Object.values(votes);
    const scores = status === "closed" ? cakes.map((_, cakeIndex) => criteria.map((_, criterionIndex) =>
      ballots.filter(ballot => ballot[criterionIndex] === cakeIndex + 1).length)) : null;
    return {
      title, status, code, cakes,
      voted: Object.hasOwn(votes, localIdentity()),
      total: admin || status === "closed" ? ballots.length : null,
      scores, closedAt: round.closedAt ?? null,
    };
  }

  function client() {
    if (!clientPromise) {
      if (!supabaseUrl || !supabasePublishableKey) throw new Error("La connexion à Supabase est incomplète.");
      clientPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "./vendor/supabase.js";
        script.onload = resolve;
        script.onerror = () => {
          script.remove();
          reject(new Error("Le client Supabase n’a pas pu être chargé."));
        };
        document.head.append(script);
      })
        .then(() => window.supabase.createClient(supabaseUrl, supabasePublishableKey))
        .catch(error => {
          clientPromise = null;
          throw error;
        });
    }
    return clientPromise;
  }

  function unwrap({ data, error }) {
    if (error) throw error;
    return data;
  }

  async function rpc(name, args) {
    const db = await client();
    return unwrap(await db.rpc(name, args));
  }

  async function authenticateVoter() {
    const db = await client();
    const { session } = unwrap(await db.auth.getSession());
    if (session) return;
    if (!voterPromise) {
      voterPromise = db.auth.signInAnonymously().then(unwrap).finally(() => { voterPromise = null; });
    }
    await voterPromise;
  }

  return {
    demo,
    now() {
      return serverOffset === undefined ? Date.now() : performance.now() + serverOffset;
    },
    async admin() {
      return demo || await rpc("ccq560_is_admin");
    },
    async login(email, password) {
      const db = await client();
      unwrap(await db.auth.signInWithPassword({ email, password }));
      try {
        if (await this.admin()) return;
      } catch (error) {
        await db.auth.signOut({ scope: "local" });
        throw error;
      }
      await db.auth.signOut({ scope: "local" });
      throw new Error("Ce compte ne fait pas partie du Pôle animation.");
    },
    async logout() {
      const db = await client();
      unwrap(await db.auth.signOut({ scope: "local" }));
    },
    async list() {
      if (!demo) return rpc("ccq560_list");
      return Object.values(localRounds()).reverse().map(round => localView(round, true));
    },
    async get(code, admin = false) {
      if (demo) return localView(localRounds()[code], admin);
      const db = await client();
      const sent = performance.now();
      const round = unwrap(await db.rpc("ccq560_round", { p_code: code, p_manage: admin }));
      if (!round) return null;
      const { serverNow, ...view } = round;
      if (Number.isFinite(serverNow)) {
        serverOffset = serverNow - (sent + performance.now()) / 2;
      }
      return view;
    },
    async create(title, cakes) {
      if (!demo) return rpc("ccq560_create", { p_title: title, p_cakes: cakes });
      return writeLocal(rounds => {
        let code;
        do {
          code = Array.from(crypto.getRandomValues(new Uint8Array(6)), n => alphabet[n % alphabet.length]).join("");
        } while (rounds[code]);
        rounds[code] = { code, title, cakes, status: "draft", votes: {} };
        return code;
      });
    },
    async transition(code, next) {
      if (!demo) return rpc("ccq560_transition", { p_code: code, p_next: next });
      return writeLocal(rounds => {
        const round = rounds[code];
        if (!round || { draft: "open", open: "closed" }[round.status] !== next) {
          throw new Error("La manche a déjà changé d’état.");
        }
        round.status = next;
        if (next === "closed") round.closedAt = Date.now();
      });
    },
    async vote(code, choices) {
      if (!demo) {
        await authenticateVoter();
        return rpc("ccq560_vote", { p_code: code, p_choices: choices });
      }
      return writeLocal(rounds => {
        const round = rounds[code];
        if (!round || round.status !== "open") throw new Error("Le vote est fermé.");
        if (choices.length !== criteria.length ||
            choices.some(choice => !Number.isInteger(choice) || choice < 1 || choice > round.cakes.length)) {
          throw new Error("Choisissez un gâteau pour chacun des quatre critères.");
        }
        const voter = localIdentity();
        if (Object.hasOwn(round.votes, voter)) return;
        round.votes[voter] = choices;
      });
    },
    async resetSample() {
      if (!demo) return;
      return writeLocal(rounds => { rounds.GATEAU = sample; });
    },
  };
})();
