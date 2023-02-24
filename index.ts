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

  const requestDate = new Date();

  // Prepare timed requests
  const requests = [neoStatusRequest, actronStatusRequest, googleRequest].map(
    getTimedPromise
  );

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

  const neoData = await neoStatusResponse.result?.json().catch(() => undefined);
  const actronData = await actronStatusResponse.result
    ?.text()
    .then(loadHtml)
    .catch(() => undefined);

  const outsideTemp =
    neoData?.lastKnownState?.MasterInfo?.LiveOutdoorTemp_oC?.toString() ?? "";

  const statuses = actronData ? getStatuses(actronData) : {};

  // date,time,neoStatusMs,googleMs,outsideTemp,clientApiStatus,wallControllerStatus,commandTransportStatus,dataProcessingStatus
  const data: (string | number | boolean)[] = [
    requestDate.toLocaleDateString("en-GB"),
    requestDate.toLocaleTimeString("en-GB"),
    neoStatusDuration,
    googleDuration,
    outsideTemp,
    getStatus(statuses, "Client API"),
    getStatus(statuses, "QUE Wall Controller Communications"),
    getStatus(statuses, "Command Transport"),
    getStatus(statuses, "Data Processing"),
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

function getStatuses($: CheerioAPI): Record<string, string> {
  const names = $(".subsystem-overview header")
    .toArray()
    .map((e) => $(e).text().trim());
  const statuses = $(".subsystem-overview .status-text")
    .toArray()
    .map((e) => $(e).text().trim());

  const obj: Record<string, string> = {};
  for (let i = 0; i < names.length; i++) {
    obj[names[i]] = statuses[i];
  }
  return obj;
}

function getStatus(
  statuses: Record<string, string>,
  subsystem: string
): string {
  return statuses[subsystem] ?? "Unknown";
}

main();
setInterval(main, 1000 * intervalSeconds);
