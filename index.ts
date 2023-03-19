import { Buffer } from "buffer";
import { CheerioAPI, load as loadHtml } from "cheerio";
import fs from "fs/promises";
require("dotenv").config();

const serial = process.env.SERIAL!;
const email = process.env.EMAIL!;
const password = process.env.PASSWORD!;
const intervalSeconds = parseFloat(process.env.INTERVAL_SECONDS!);

// Request options
const cache: RequestCache = "no-store";
const headers: HeadersInit = {
  Authorization:
    "Basic " + Buffer.from(`${email}:${password}`).toString("base64"),
};

// Request URLs
const nimbusBaseUrl = "https://nimbus.actronair.com.au";
const nimbusApiBaseUrl = `${nimbusBaseUrl}/api/v0/client/ac-systems`;

const actronStatusUrl = `${nimbusBaseUrl}/status`;
const neoStatusUrl = `${nimbusApiBaseUrl}/status/latest?serial=${serial}`;
const neoPingUrl = `${nimbusApiBaseUrl}/cmds/send?serial=${serial}`;
const googleUrl = "https://www.google.com.au/";

async function main(): Promise<void> {
  // Request promises
  const neoStatusRequest = fetch(neoStatusUrl, { cache, headers });
  const neoPingRequest = fetch(neoPingUrl, {
    cache,
    headers,
    method: "POST",
    body: JSON.stringify({
      command: {
        type: "ping",
      },
    }),
  });
  const actronStatusRequest = fetch(actronStatusUrl, { cache });
  const googleRequest = fetch(googleUrl, { cache });

  const requestDate = new Date();

  // Prepare timed requests
  const requests = [
    neoStatusRequest,
    neoPingRequest,
    actronStatusRequest,
    googleRequest,
  ].map(getTimedPromise);

  // Perform requests
  const [
    neoStatusResponse,
    neoPingResponse,
    actronStatusResponse,
    googleResponse,
  ] = await Promise.all(requests);

  // Get request duration
  const neoStatusDuration = getDuration(neoStatusResponse);
  const neoPingDuration = getDuration(neoPingResponse);
  const googleDuration = getDuration(googleResponse);

  const neoData = await neoStatusResponse.result?.json().catch(() => undefined);
  const pingData = await neoPingResponse.result?.json().catch(() => undefined);
  const actronData = await actronStatusResponse.result
    ?.text()
    .then(loadHtml)
    .catch(() => undefined);

  const outsideTemp =
    neoData?.lastKnownState?.MasterInfo?.LiveOutdoorTemp_oC?.toString() ?? "";

  const statuses = actronData ? getStatuses(actronData) : {};

  // date,time,neoStatusMs,neoPingCmdMs,googleMs,outsideTemp,clientApiStatus,wallControllerStatus,commandTransportStatus,dataProcessingStatus,neoPingCmdReportedMs
  const data: (string | number | boolean)[] = [
    requestDate.toLocaleDateString("en-GB"),
    requestDate.toLocaleTimeString("en-GB"),
    neoStatusDuration,
    neoPingDuration,
    googleDuration,
    outsideTemp,
    getStatus(statuses, "Client API"),
    getStatus(statuses, "QUE Wall Controller Communications"),
    getStatus(statuses, "Command Transport"),
    getStatus(statuses, "Data Processing"),
    pingData?.mwcResponseTime ?? "",
  ];

  fs.appendFile("data.csv", data.join(",") + "\n");
}

type TimedPromise<T> = {
  result: T;
  duration: number;
};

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

function getDuration(timedPromise: TimedPromise<unknown>): string {
  return timedPromise.result ? timedPromise.duration.toString() : "";
}

main();
setInterval(main, 1000 * intervalSeconds);
