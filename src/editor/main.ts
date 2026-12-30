import { connect } from "@bakingcore/sdk";
import { mount } from "svelte";
import App from "./App.svelte";
import InGame from "./InGame.svelte";
import NoScene from "./NoScene.svelte";
import { language } from "./language.ts";
import "./style.css";

document.documentElement.lang = language;
const target = document.body;
const baking = await connect();
/**
 * Holds `edit` when the user chose a scene in the app, `create` when they want a new
 * one, or `inGame` in the window above the game.
 */
const query = new URLSearchParams(location.search);
if (query.has("inGame")) {
  document.documentElement.classList.add("in-game");
  const scene = query.get("variant");
  if (scene) mount(InGame, { target, props: { baking, scene } });
  else mount(NoScene, { target });
} else {
  const scene = query.has("edit") ? (query.get("variant") ?? undefined) : undefined;
  const create = query.has("create");
  if (create) {
    // Only once: the page loads again by itself when the connection was lost.
    query.delete("create");
    history.replaceState(null, "", `?${query}${location.hash}`);
  }
  mount(App, { target, props: { baking, scene, create } });
}
