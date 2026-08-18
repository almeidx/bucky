import { describe, expect, it } from "vitest";
import { makeConnection } from "../app/appRenderPropsStateTestFixtures.js";
import { connectionRemovalIdentity } from "./connectionRemovalPresentation.js";

describe("connectionRemovalIdentity", () => {
  it("distinguishes a connection with safe provider, endpoint, region, and key details", () => {
    expect(connectionRemovalIdentity(makeConnection())).toBe(
      "AWS S3 · https://s3.amazonaws.com/ · us-east-1 · AKIA...TEST",
    );
  });

  it("redacts endpoint credentials and sensitive parameters", () => {
    const identity = connectionRemovalIdentity({
      ...makeConnection(),
      endpoint: "https://alice:secret@s3.example.test/?token=raw&mode=path",
    });

    expect(identity).toContain("https://[REDACTED]:[REDACTED]@s3.example.test/");
    expect(identity).toContain("token=[REDACTED]");
    expect(identity).not.toContain("secret");
    expect(identity).not.toContain("token=raw");
  });
});
