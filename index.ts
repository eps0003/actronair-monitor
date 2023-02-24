import { Buffer } from "buffer";
import { CheerioAPI, load as loadHtml } from "cheerio";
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
  // Request options
  const cache: RequestCache = "no-store";
  const headers: HeadersInit = {
    Authorization:
      "Basic " + Buffer.from(`${email}:${password}`).toString("base64"),
  };

  // Request URLs
  const nimbusBaseUrl = "https://nimbus.actronair.com.au";
  const actronStatusUrl = `${nimbusBaseUrl}/status`;
  const neoStatusUrl = `${nimbusBaseUrl}/api/v0/client/ac-systems/status/latest?serial=${serial}`;
  const googleUrl = "https://www.google.com.au/";

  // Request promises
  const neoStatusRequest = fetch(neoStatusUrl, { cache, headers });
  const actronStatusRequest = fetch(actronStatusUrl, { cache });
  const googleRequest = fetch(googleUrl, { cache });

  // Prepare timed requests
  const requests = [neoStatusRequest, actronStatusRequest, googleRequest].map(
    getTimedPromise
  );

  const requestDate = new Date();

  // Perform requests
  const [neoStatusResponse, actronStatusResponse, googleResponse] =
    await Promise.all(requests);

  // Get request duration
  const neoStatusDuration = neoStatusResponse.result
    ? neoStatusResponse.duration.toString()
    : "";
  const googleDuration = googleResponse.result
    ? googleResponse.duration.toString()
    : "";

  const neoData = await neoStatusResponse.result?.json();
  const actronData = await actronStatusResponse.result?.text().then(loadHtml);

  const outsideTemp =
    neoData?.lastKnownState?.MasterInfo?.LiveOutdoorTemp_oC?.toString() ?? "";
  const clientApiStatus = actronData ? getStatus(actronData, "Client API") : "";
  const wallControllerStatus = actronData
    ? getStatus(actronData, "QUE Wall Controller Communications")
    : "";

  // date,neoStatusMs,googleMs,outsideTemp,clientApiStatus,wallControllerStatus
  const data: (string | number | boolean)[] = [
    requestDate.toISOString(),
    neoStatusDuration,
    googleDuration,
    outsideTemp,
    clientApiStatus,
    wallControllerStatus,
  ];

  fs.appendFile("data.csv", data.join(",") + "\n");
}

async function getTimedPromise<T>(
  promise: Promise<T>
): Promise<TimedPromise<T | null>> {
  const startTime = new Date().getTime();
  const result = await promise.catch(() => null);
  const endTime = new Date().getTime();
  const duration = endTime - startTime;
  return { result, duration };
}

function getStatus($: CheerioAPI, subsystem: string): string {
  const status = $(`header:contains("${subsystem}")`)
    .siblings("div")
    .find(".status-text")
    .text()
    .trim();
  return status;
}

main();
setInterval(main, 1000 * intervalSeconds);
