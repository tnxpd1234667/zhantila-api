'use strict';

const ROLE_WEIGHTS = {
  customer: 1,
  moderator: 2,
  admin: 3,
  superadmin: 4,
};

const ROLE_WEIGHT_ENTRIES = Object.entries(ROLE_WEIGHTS).map(
  ([name, weight]) => ({
    name,
    weight,
  })
);

module.exports = { ROLE_WEIGHTS, ROLE_WEIGHT_ENTRIES };
