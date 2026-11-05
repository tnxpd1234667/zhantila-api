'use strict';

const LOCATIONS = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    name: 'Ethiopia',
    type: 'country',
    parent_location_id: null,
    country_code: 'ET',
    latitude: null,
    longitude: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    name: 'Addis Ababa',
    type: 'city',
    parent_location_id: '10000000-0000-4000-8000-000000000001',
    country_code: 'ET',
    latitude: 9.0320,
    longitude: 38.7469,
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    name: 'Bole',
    type: 'district',
    parent_location_id: '10000000-0000-4000-8000-000000000002',
    country_code: 'ET',
    latitude: 8.9970,
    longitude: 38.7890,
  },
  {
    id: '20000000-0000-4000-8000-000000000001',
    name: 'Kenya',
    type: 'country',
    parent_location_id: null,
    country_code: 'KE',
    latitude: null,
    longitude: null,
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    name: 'Nairobi',
    type: 'city',
    parent_location_id: '20000000-0000-4000-8000-000000000001',
    country_code: 'KE',
    latitude: -1.2864,
    longitude: 36.8172,
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    name: 'Westlands',
    type: 'district',
    parent_location_id: '20000000-0000-4000-8000-000000000002',
    country_code: 'KE',
    latitude: -1.2676,
    longitude: 36.8108,
  },
];

module.exports = { LOCATIONS };
