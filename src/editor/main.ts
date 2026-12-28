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
/** Given by the window above the game, when the player wants to move things. */
const query = new URLSearchParams(location.search);
if (query.has("inGame")) {
  document.documentElement.classList.add("in-game");
  const scene = query.get("variant");
  if (scene) mount(InGame, { target, props: { baking, scene } });
  else mount(NoScene, { target });
} else {
  mount(App, { target, props: { baking } });
}
