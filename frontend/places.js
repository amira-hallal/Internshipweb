const areasByCity = {
  "Beirut": [
    "Hamra", "Achrafieh", "Gemmayzeh", "Mar Mikhael", "Downtown Beirut",
    "Verdun", "Raouche", "Manara", "Koraytem", "Ain El Mreisseh",
    "Badaro", "Sodeco", "Sanayeh", "Msaytbeh", "Mar Elias", "Dahye",
    "Mazraa", "Tariq El Jdideh"
  ],
  "Mount Lebanon": [
    "Jounieh", "Byblos", "Baabda", "Aley", "Beit Mery"
  ],
  "North Lebanon": [
    "Tripoli", "Zgharta", "Koura", "Batroun"
  ],
  "South Lebanon": [
    "Sidon", "Tyre", "Jezzine", "Nabatieh", "Marjayoun",
    "Bint Jbeil", "Hasbaya"
  ],
  "Bekaa": [
    "Zahle", "Chtaura", "Rayak"
  ],
  "Akkar": [
    "Halba", "Qoubaiyat"
  ],
  "Baalbek-Hermel": [
    "Baalbek", "Hermel"
  ]
};

const locationFields = [
  {
    cityId: "student-city",
    areaId: "student-area",
    cityLabel: "Choose a city",
    areaLabel: "Choose an area"
  },
  {
    cityId: "filter-city",
    areaId: "filter-area",
    cityLabel: "Any city",
    areaLabel: "Any area"
  },
  {
    cityId: "company-city",
    areaId: "company-area",
    cityLabel: "Choose a city",
    areaLabel: "Choose an area"
  },
  {
    cityId: "internship-city",
    areaId: "internship-area",
    cityLabel: "Choose a city",
    areaLabel: "Choose an area"
  }
];

function addOption(select, value, label) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  select.appendChild(option);
}

function updateAreas(citySelect, areaSelect, areaLabel) {
  areaSelect.innerHTML = "";
  addOption(areaSelect, "", areaLabel);

  const areas = areasByCity[citySelect.value] || [];

  areas.forEach(function (area) {
    addOption(areaSelect, area, area);
  });
}

locationFields.forEach(function (field) {
  const citySelect = document.getElementById(field.cityId);
  const areaSelect = document.getElementById(field.areaId);

  if (!citySelect || !areaSelect) {
    return;
  }

  citySelect.innerHTML = "";
  addOption(citySelect, "", field.cityLabel);

  Object.keys(areasByCity).forEach(function (city) {
    addOption(citySelect, city, city);
  });

  updateAreas(citySelect, areaSelect, field.areaLabel);

  citySelect.addEventListener("change", function () {
    updateAreas(citySelect, areaSelect, field.areaLabel);
  });
});
