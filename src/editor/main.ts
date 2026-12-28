import { connect } from "@bakingcore/sdk";
import { mount } from "svelte";
import App from "./App.svelte";
import { language } from "./language.ts";
import "./style.css";

document.documentElement.lang = language;
mount(App, { target: document.body, props: { baking: await connect() } });
