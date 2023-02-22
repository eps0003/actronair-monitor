import { Buffer } from "buffer";
import { CheerioAPI, load } from "cheerio";
import fs from "fs/promises";
require("dotenv").config();

const serial = process.env.SERIAL!;
const email = process.env.EMAIL!;
const password = process.env.PASSWORD!;
const intervalSeconds = parseFloat(process.env.INTERVAL_SECONDS!);

type TimedPromise<T> = {
  result: T;
  duration: number;
};

async function main(): Promise<void> {
  const baseUrl = "https://nimbus.actronair.com.au/api/v0/client/ac-systems";
  const headers = {
    Authorization:
      "Basic " + Buffer.from(`${email}:${password}`).toString("base64"),
  };

  const neoStatusUrl = `${baseUrl}/status/latest?serial=${serial}`;
  const neoStatusRequest = fetch(neoStatusUrl, { headers }).then(json);

  const googleRequest = fetch("https://www.google.com.au/");

  const actronStatusRequest = fetch("https://nimbus.actronair.com.au/status")
    .then((response) => response.text())
    .then((text) => {
      const $ = load(text);
      return {
        clientApi: getStatus($, "Client API"),
        wallController: getStatus($, "QUE Wall Controller Communications"),
      };
    });

  const requestDate = new Date();
  const requests = [neoStatusRequest, actronStatusRequest, googleRequest].map(
    getDurationMs
  );

  const [neoStatusResponse, actronStatusResponse, googleResponse] =
    await Promise.allSettled(requests);

  const neoStatusMs =
    neoStatusResponse.status === "fulfilled"
      ? neoStatusResponse.value.duration.toString()
      : "";
  const googleMs =
    googleResponse.status === "fulfilled"
      ? googleResponse.value.duration.toString()
      : "";
  const outsideTemp =
    neoStatusResponse.status === "fulfilled"
      ? neoStatusResponse.value.result.lastKnownState?.MasterInfo?.LiveOutdoorTemp_oC?.toString() ??
        ""
      : "";
  const clientApiStatus =
    actronStatusResponse.status === "fulfilled"
      ? actronStatusResponse.value.result.clientApi
      : "Unknown";
  const wallControllerStatus =
    actronStatusResponse.status === "fulfilled"
      ? actronStatusResponse.value.result.wallController
      : "Unknown";

  // date,neoStatusMs,googleMs,outsideTemp,clientApiStatus,wallControllerStatus
  const data: (string | number | boolean)[] = [
    requestDate.toISOString(),
    neoStatusMs,
    googleMs,
    outsideTemp,
    clientApiStatus,
    wallControllerStatus,
  ];

  fs.appendFile("data.csv", data.join(",") + "\n");
}

async function getDurationMs<T>(promise: Promise<T>): Promise<TimedPromise<T>> {
  const startDate = new Date();
  const result = await promise;
  const endDate = new Date();
  const duration = endDate.getTime() - startDate.getTime();
  return { result, duration };
}

async function json(response: Response): Promise<any> {
  return await response.json();
}

function getStatus($: CheerioAPI, subsystem: string): string {
  const status = $(`header:contains("${subsystem}")`)
    .siblings("div")
    .find(".status-text")
    .text()
    .trim();
  return status || "Unknown";
}

main();
setInterval(main, 1000 * intervalSeconds);
