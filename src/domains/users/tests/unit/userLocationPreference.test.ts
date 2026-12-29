import { describe, expect, it } from "@jest/globals";
import { updateUserSchema } from "../../request-schemas/updateUsers.schema";

const preference = {
  provider: "geoapify",
  provider_place_id: "example-place",
  display_name: "Bole",
  formatted_address: "Bole, Addis Ababa, Ethiopia",
  city: "Addis Ababa",
  state: null,
  country: "Ethiopia",
  country_code: "ET",
  latitude: 8.99,
  longitude: 38.79,
  result_type: "suburb",
  attribution: "Geoapify",
};

describe("account location preference", () => {
  it("accepts a preference and an explicit clear without changing the legacy ID", () => {
    expect(updateUserSchema.parse({ location_preference: preference })).toEqual({
      location_preference: preference,
    });
    expect(updateUserSchema.parse({ location_preference: null })).toEqual({
      location_preference: null,
    });
  });

  it("rejects invalid coordinates and empty updates", () => {
    expect(updateUserSchema.safeParse({
      location_preference: { ...preference, latitude: 91 },
    }).success).toBe(false);
    expect(updateUserSchema.safeParse({}).success).toBe(false);
  });
});
