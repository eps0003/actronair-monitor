import { Buffer } from "buffer";
require("dotenv").config();

const serial = process.env.SERIAL!;
const email = process.env.EMAIL!;
const password = process.env.PASSWORD!;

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

  const neoPingUrl = `${baseUrl}/cmds/send?serial=${serial}`;
  const neoPingRequest = fetch(neoPingUrl, {
    headers,
    method: "POST",
    body: JSON.stringify({
      command: {
        type: "ping",
      },
    }),
  }).then(json);

  const requests = [neoStatusRequest, neoPingRequest, googleRequest].map(
    getDurationMs
  );
  const responses = await Promise.all(requests);
  console.log(responses);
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

main();
