import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
const adb = process.env.LOCALAPPDATA + "/Android/Sdk/platform-tools/adb.exe";
const transport = process.argv[2];
if (!/^\d+$/.test(transport ?? "")) throw Error("Pass a physical phone transport ID.");
const run = (...args) => execFileSync(adb, ["-t",transport,...args], {encoding:"utf8"}).trim();
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
run("shell","am","force-stop","dev.marwane.hexapod");
run("shell","am","start","-n","dev.marwane.hexapod/.MainActivity");
await wait(4000);
const pid=run("shell","pidof","dev.marwane.hexapod");
run("forward","tcp:9224","localabstract:webview_devtools_remote_"+pid);
let browser;
try {
 browser=await chromium.connectOverCDP("http://127.0.0.1:9224");
 const page=browser.contexts()[0].pages().find(p=>p.url().includes("native.html"));
 if(!page) throw Error("WebView not found");
 const click=async name=>{const item=page.getByRole("button",{name,exact:true}).first();await item.waitFor({state:"attached",timeout:10000});await item.evaluate(e=>e.click());};
 const screen=async name=>{await page.locator(".hexapod-app.mode-"+name).waitFor({state:"attached",timeout:12000});await wait(500);};
 const systemBack=async()=>{run("shell","input","keyevent","4");await wait(900);};
 await screen("home");
 await click("Car remote");await screen("car");await wait(1500);
 await systemBack();await screen("home");console.log("Car remote system Back returned home");
 await click("Hexapod");await screen("hexapod");await click("All modes");await screen("home");console.log("Hexapod header Back returned home");
 await click("Voice control");await screen("voice");await click("Speech models");await wait(400);
 await systemBack();await page.getByRole("heading",{name:"Speak, review, then send."}).waitFor({state:"attached",timeout:10000});
 await systemBack();await screen("home");console.log("Voice models and Voice system Back returned to previous screens");
 await click("Projects");await screen("projects");await click("New project");await systemBack();
 await page.getByRole("heading",{name:"Your projects"}).waitFor({state:"attached",timeout:10000});
 await systemBack();await screen("home");console.log("Project form and Projects system Back returned to previous screens");
 if(run("shell","pidof","dev.marwane.hexapod")!==pid)throw Error("Activity process changed");
 console.log("App process remained alive");
} finally {if(browser)await browser.close();run("forward","--remove","tcp:9224");}

