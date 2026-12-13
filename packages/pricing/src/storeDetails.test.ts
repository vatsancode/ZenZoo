import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GST_ADDRESS_MAX, STATE_OPTIONS, stateName } from "./gst";
import {
  addressLines,
  checkGstForStore,
  checkStoreDetails,
  gstBillAddress,
  storeAddressText,
  cleanStoreDetails,
  EMPTY_STORE_DETAILS,
  type StoreDetails,
} from "./storeDetails";

const good: StoreDetails = {
  addressLine1: "12 Main Road",
  addressLine2: "Near bus stand, Anna Nagar",
  city: "Chennai",
  stateCode: "33",
  pinCode: "600040",
  phone: "98400 12345",
  email: "Shop@Example.com",
};

const problems = (details: StoreDetails) => checkStoreDetails(cleanStoreDetails(details));

describe("store details check", () => {
  it("accepts a full address", () => {
    assert.deepEqual(problems(good), {});
  });

  it("needs only line 1, city, state and PIN; phone, email and line 2 may be empty", () => {
    assert.deepEqual(
      problems({ ...EMPTY_STORE_DETAILS, addressLine1: "1 Road", city: "Chennai", stateCode: "33", pinCode: "600001" }),
      {},
    );
    const errors = problems(EMPTY_STORE_DETAILS);
    assert.deepEqual(Object.keys(errors).sort(), ["addressLine1", "city", "pinCode", "stateCode"]);
  });

  it("refuses a PIN that isn't 6 digits or starts with 0", () => {
    for (const pinCode of ["60004", "6000401", "060040", "60004a"]) {
      assert.ok(problems({ ...good, pinCode }).pinCode, pinCode);
    }
    assert.equal(problems({ ...good, pinCode: "600 040" }).pinCode, undefined);
  });

  it("refuses a state that isn't on the list, and a code with no name", () => {
    assert.ok(problems({ ...good, stateCode: "Tamil Nadu" }).stateCode);
    assert.ok(problems({ ...good, stateCode: "25" }).stateCode);
    assert.equal(problems({ ...good, stateCode: "33" }).stateCode, undefined);
  });

  it("refuses a phone with too few or too many digits, any country otherwise", () => {
    assert.ok(problems({ ...good, phone: "12345" }).phone);
    assert.ok(problems({ ...good, phone: "1234567890123456" }).phone);
    assert.equal(problems({ ...good, phone: "+44 20 7946 0958" }).phone, undefined);
    assert.equal(problems({ ...good, phone: "" }).phone, undefined);
  });

  it("refuses an email that doesn't look like one", () => {
    for (const email of ["shop", "shop@", "shop@example", "sh op@example.com"]) {
      assert.ok(problems({ ...good, email }).email, email);
    }
  });

  it("refuses text longer than its column", () => {
    assert.ok(problems({ ...good, addressLine1: "a".repeat(101) }).addressLine1);
    assert.ok(problems({ ...good, addressLine2: "a".repeat(101) }).addressLine2);
    assert.ok(problems({ ...good, city: "a".repeat(61) }).city);
  });
});

describe("store details cleaning", () => {
  it("tidies spaces and strips a phone to its digits, keeping a leading +", () => {
    const cleaned = cleanStoreDetails({ ...good, addressLine1: "  12   Main  Road ", phone: "(+91) 98400-12345" });
    assert.equal(cleaned.addressLine1, "12 Main Road");
    assert.equal(cleaned.phone, "919840012345");
    assert.equal(cleanStoreDetails({ ...good, phone: "+91 98400 12345" }).phone, "+919840012345");
  });

  it("lower-cases the email", () => {
    assert.equal(cleanStoreDetails(good).email, "shop@example.com");
  });
});

describe("states and printed address", () => {
  it("looks a state's words up from its code, in a list sorted by name", () => {
    assert.equal(stateName("33"), "Tamil Nadu");
    assert.equal(stateName("99"), null);
    const names = STATE_OPTIONS.map((option) => option.name);
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)));
  });

  it("writes the address in two lines, and none when there is no address", () => {
    assert.deepEqual(addressLines(good), [
      "12 Main Road, Near bus stand, Anna Nagar",
      "Chennai, Tamil Nadu 600040",
    ]);
    assert.deepEqual(addressLines(EMPTY_STORE_DETAILS), []);
  });
});

describe("GST bill address", () => {
  const gst = {
    enabled: true,
    gstin: "33ABCDE1234F1Z7",
    businessName: "Shop",
    address: "Typed registered address",
    addressSame: true,
  };

  it("uses the store's address while the switch is on, so it follows the store", () => {
    assert.equal(
      gstBillAddress(gst, good),
      "12 Main Road, Near bus stand, Anna Nagar, Chennai, Tamil Nadu 600040",
    );
    const moved = { ...good, addressLine1: "5 New Street", addressLine2: "" };
    assert.equal(gstBillAddress(gst, moved), "5 New Street, Chennai, Tamil Nadu 600040");
  });

  it("uses the typed address while the switch is off", () => {
    assert.equal(gstBillAddress({ ...gst, addressSame: false }, good), "Typed registered address");
  });

  it("writes the store's address as one line for a sale without GST, and nothing without one", () => {
    assert.equal(
      storeAddressText(good),
      "12 Main Road, Near bus stand, Anna Nagar, Chennai, Tamil Nadu 600040",
    );
    assert.equal(storeAddressText(EMPTY_STORE_DETAILS), "");
  });

  it("never runs past what a sale can keep", () => {
    const long = { ...good, addressLine1: "a".repeat(100), addressLine2: "b".repeat(100) };
    assert.ok(gstBillAddress(gst, { ...long, city: "c".repeat(60) }).length <= GST_ADDRESS_MAX);
  });

  it("refuses the switch on for a store with no address, but not off", () => {
    assert.deepEqual(checkGstForStore(gst, good), {});
    assert.ok(checkGstForStore(gst, EMPTY_STORE_DETAILS).address);
    assert.deepEqual(checkGstForStore({ ...gst, addressSame: false }, EMPTY_STORE_DETAILS), {});
    assert.deepEqual(checkGstForStore({ ...gst, enabled: false }, EMPTY_STORE_DETAILS), {});
  });
});
