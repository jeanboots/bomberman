// Helper Linear pour agents IA — lit la clé API depuis ~/.lin/store.apiKey.json
// Usage : node tools/linear.mjs next | show JON-N | done JON-N "résumé"
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const API = "https://api.linear.app/graphql";
const KEY = JSON.parse(fs.readFileSync(path.join(os.homedir(), ".lin", "store.apiKey.json"), "utf8"));
const PROJECT_ID = "1193eb71-49b7-4f08-86bd-d12da42fa66c"; // « Bomberman Clone v1 » (équipe JON)
const STATE_DONE_ID = "45b49cb5-c23f-4f53-b2d5-e2e1c18e412a";

async function gql(query, variables) {
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: KEY },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(`GraphQL: ${JSON.stringify(json.errors)}`);
  return json.data;
}

// Récupère tous les tickets du projet + relations sortantes → graphe de dépendances côté client.
// project(id:) direct (pas team→projects) pour rester sous la limite de complexité de l'API (10000).
async function fetchGraph() {
  const d = await gql(
    `query($id: String!) {
       project(id: $id) {
         id name
         issues(first: 30) {
           nodes {
             id identifier title state { name } description
             relations { nodes { __typename ... on IssueRelation { type relatedIssue { identifier } } } }
           }
         }
       }
     }`,
    { id: PROJECT_ID },
  );
  const project = d.project;
  if (!project) throw new Error("Projet Linear introuvable");
  const issues = project.issues.nodes;
  const blockers = {};
  for (const i of issues) blockers[i.identifier] = [];
  for (const i of issues) {
    for (const r of i.relations.nodes) {
      if (r.type === "blocks" && blockers[r.relatedIssue.identifier]) {
        blockers[r.relatedIssue.identifier].push(i.identifier);
      }
    }
  }
  return { project, issues, blockers };
}

const isDone = (i) => i.state.name === "Done";
const bmNum = (t) => parseInt((t.match(/BM-(\d+)/) || [])[1] || "999", 10);

async function cmdNext() {
  const { issues, blockers } = await fetchGraph();
  const open = issues.filter((i) => !isDone(i) && i.state.name !== "Canceled");
  if (!open.length) {
    console.log("🎉 Tous les tickets sont Done — projet terminé !");
    return;
  }
  const ready = open.filter((i) =>
    blockers[i.identifier].every((b) => isDone(issues.find((x) => x.identifier === b))),
  );
  if (!ready.length) {
    console.log("Aucun ticket non bloqué pour l'instant — certains tickets sont encore en cours.");
    return;
  }
  ready.sort((a, b) => bmNum(a.title) - bmNum(b.title));
  console.log("Tickets que tu peux démarrer maintenant :");
  for (const i of ready) console.log(`  ${i.identifier}  [${i.state.name}]  ${i.title}`);
}

async function cmdShow(identifier) {
  const { issues, blockers } = await fetchGraph();
  const i = issues.find((x) => x.identifier === identifier);
  if (!i) throw new Error(`Ticket ${identifier} introuvable dans le projet`);
  console.log(`\n${i.identifier} — ${i.title}`);
  console.log(`État : ${i.state.name}\n`);
  console.log(i.description || "(pas de description)");
  const bl = blockers[i.identifier];
  console.log("\n--- Dépendances (blocked by) ---");
  if (!bl.length) console.log("Aucune — ticket de départ.");
  for (const b of bl) {
    const bi = issues.find((x) => x.identifier === b);
    console.log(`  ${b} [${bi.state.name}] ${bi.title}`);
  }
  const blockedByMe = issues.filter((x) => blockers[x.identifier].includes(i.identifier));
  if (blockedByMe.length) {
    console.log("\n--- Tickets bloqués par celui-ci ---");
    for (const x of blockedByMe) console.log(`  ${x.identifier} [${x.state.name}] ${x.title}`);
  }
}

async function cmdDone(identifier, body) {
  const { issues } = await fetchGraph();
  const i = issues.find((x) => x.identifier === identifier);
  if (!i) throw new Error(`Ticket ${identifier} introuvable dans le projet`);
  if (isDone(i)) {
    console.log(`${identifier} est déjà Done.`);
    return;
  }
  await gql(
    `mutation($id: String!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { success issue { identifier state { name } } } }`,
    { id: i.id, input: { stateId: STATE_DONE_ID } },
  );
  if (body) {
    await gql(
      `mutation($input: CommentCreateInput!) { commentCreate(input: $input) { success } }`,
      { input: { issueId: i.id, body } },
    );
  }
  console.log(`✅ ${identifier} → Done${body ? " + commentaire posté" : ""}`);
}

const [cmd, ...args] = process.argv.slice(2);
try {
  if (cmd === "next") await cmdNext();
  else if (cmd === "show" && args[0]) await cmdShow(args[0]);
  else if (cmd === "done" && args[0]) await cmdDone(args[0], args.slice(1).join(" "));
  else {
    console.log('Usage: node tools/linear.mjs next | show JON-N | done JON-N "résumé du travail"');
    process.exit(1);
  }
} catch (e) {
  console.error("ERREUR:", e.message);
  process.exit(1);
}
