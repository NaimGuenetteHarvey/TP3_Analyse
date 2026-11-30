/* Chargement des terrains, recherche et sélection pour l’US3. */
(async function () {
  const liste = document.querySelector('#terrain-list');
  const message = document.querySelector('#app-message');
  const champRecherche = document.querySelector('#terrain-search');
  const compteur = document.querySelector('#result-count');
  const resume = document.querySelector('#filter-summary');
  const filtreSport = document.querySelector('#sport-filter');
  const boutonRetirerFiltre = document.querySelector('#sport-filter-reset');
  // Défini par js/filtres.js (US2). S'il est absent, la liste des terrains s'affiche quand même.
  const filtres = window.FiltresTerrains;
  if (!filtres) console.error('js/filtres.js n’est pas chargé : vérifiez le fichier et la balise <script> dans index.html.');
  const jeuxDisponibles = ['normal', 'limites', 'erreurs'];
  const parametres = new URLSearchParams(window.location.search);
  const jeuDemande = parametres.get('jeu');
  const jeu = jeuxDisponibles.includes(jeuDemande) ? jeuDemande : 'normal';
  const terrainIdDemande = parametres.get('terrainId');
  // US1 : ?demoUs1=erreur simule un échec de chargement (toujours),
  // ?demoUs1=erreur-une-fois le simule seulement au premier essai.
  const demoUs1 = parametres.get('demoUs1');
  let echecSimuleDejaFait = false;
  let erreurChargement = false;
  let terrains = [];
  let terrainSelectionne = null;

  await chargerEtAfficher();

  champRecherche.addEventListener('input', afficherListe);
  filtreSport.addEventListener('change', afficherListe);
  boutonRetirerFiltre.addEventListener('click', () => {
    filtreSport.value = '';
    afficherListe();
    filtreSport.focus();
  });

  liste.addEventListener('click', (evenement) => {
    const bouton = evenement.target.closest('[data-id]');
    if (!bouton) return;
    terrainSelectionne = terrains.find((terrain) => String(terrain.id) === bouton.dataset.id) || null;
    liste.querySelectorAll('.terrain-card').forEach((carte) => {
      const selectionnee = carte === bouton;
      carte.classList.toggle('is-selected', selectionnee);
      carte.setAttribute('aria-pressed', String(selectionnee));
    });
    afficherFiche();
  });

  // US1 : bouton « Réessayer » affiché quand le chargement des terrains échoue.
  liste.addEventListener('click', async (evenement) => {
    if (!evenement.target.closest('[data-action="reessayer"]')) return;
    await chargerEtAfficher();
    if (erreurChargement) liste.querySelector('[data-action="reessayer"]')?.focus();
  });

  function afficherFiche() {
    window.DetailsTerrain.afficher(terrainSelectionne);
    if (terrainSelectionne) {
      const panel = document.querySelector('#detail-panel');
      window.DisponibilitesTerrain.afficher(panel, terrainSelectionne, async (id) => {
        const simulerRetrait = parametres.get('demoUs4') === 'retrait'
          && jeu === 'normal' && String(id) === '2';
        const jeuVerification = simulerRetrait ? 'us4-retrait' : jeu;
        const donneesActuelles = await chargerTerrains(jeuVerification, { cache: 'no-store' });
        return donneesActuelles.find((terrain) => terrain && String(terrain.id) === String(id));
      });
    }
  }

  // US1 : charge les terrains puis affiche la liste (ou le message d'erreur).
  async function chargerEtAfficher() {
    erreurChargement = false;
    liste.innerHTML = '<p class="empty-list">Chargement des terrains…</p>';
    try {
      if (demoUs1 === 'erreur' || (demoUs1 === 'erreur-une-fois' && !echecSimuleDejaFait)) {
        echecSimuleDejaFait = true;
        throw new Error('Échec de chargement simulé (demoUs1)');
      }
      terrains = await chargerTerrains();
    } catch (erreur) {
      console.error(erreur);
      terrains = [];
      erreurChargement = true;
      afficherListe();
      return;
    }

    remplirFiltreSport();
    afficherListe();

    if (terrainIdDemande !== null) {
      terrainSelectionne = terrains.find((terrain) => terrain && String(terrain.id) === terrainIdDemande) || null;
      if (terrainSelectionne) afficherListe();
      afficherFiche();
    }
  }

  async function chargerTerrains(jeuACharger = jeu, options) {
    const reponse = await fetch('data/' + jeuACharger + '.json', options);
    if (!reponse.ok) throw new Error('Chargement impossible');

    const contenu = await reponse.text();
    const donnees = contenu.trim() ? JSON.parse(contenu) : { terrains: [] };
    const donneesTerrains = Array.isArray(donnees) ? donnees : donnees.terrains;
    if (!Array.isArray(donneesTerrains)) throw new Error('Format de données invalide');
    return donneesTerrains;
  }

  function afficherListe() {
    if (erreurChargement) {
      afficherErreurChargement();
      return;
    }
    const recherche = normaliser(champRecherche.value.trim());
    const sportChoisi = filtreSport.value;
    boutonRetirerFiltre.hidden = !sportChoisi;
    const resultats = terrains.filter((terrain) => {
      if (filtres && !filtres.correspondAuSport(terrain, sportChoisi)) return false;
      const texte = normaliser([
        terrain.nom,
        terrain.municipalite,
        terrain.type,
        terrain.sports ?? terrain.sport
      ].flat().filter(Boolean).join(' '));
      return texte.includes(recherche);
    });

    compteur.textContent = resultats.length + (resultats.length === 1 ? ' terrain' : ' terrains');
    const criteres = [];
    if (recherche) criteres.push('« ' + champRecherche.value.trim() + ' »');
    if (sportChoisi) criteres.push('sport : ' + sportChoisi);
    resume.textContent = criteres.length
      ? resultats.length + (resultats.length === 1 ? ' résultat' : ' résultats') + ' pour ' + criteres.join(' + ')
      : 'Tapez une ville ou un sport pour trouver rapidement un terrain.';

    if (terrainSelectionne && !resultats.some((terrain) => String(terrain.id) === String(terrainSelectionne.id))) {
      terrainSelectionne = null;
      document.querySelector('#detail-panel').innerHTML =
        '<div class="empty-state"><p class="eyebrow">Détails</p><h2 id="detail-title">Choisissez un terrain dans les résultats.</h2></div>';
    }

    if (terrains.length === 0) {
      liste.innerHTML = '<p class="empty-list">Aucun terrain n’a été trouvé.</p>';
      return;
    }

    if (resultats.length === 0) {
      liste.innerHTML = '<p class="empty-list">Aucun terrain n’a été trouvé. Modifiez la recherche ou retirez le filtre.</p>';
      return;
    }

    liste.innerHTML = resultats.map((terrain) => {
      const selectionnee = terrainSelectionne && String(terrainSelectionne.id) === String(terrain.id);
      return '<button class="terrain-card' + (selectionnee ? ' is-selected' : '') + '" type="button" data-id="' + echapper(terrain.id) + '" aria-pressed="' + Boolean(selectionnee) + '">' +
        '<span class="card-copy">' +
          '<span class="card-name">' + echapper(valeurOuIndisponible(terrain.nom)) + '</span>' +
          '<span class="card-meta">' + echapper(valeurOuIndisponible(terrain.type)) + '</span>' +
          '<span class="card-meta">' + echapper(formaterSports(terrain.sports ?? terrain.sport)) + ' · ' + echapper(valeurOuIndisponible(terrain.municipalite)) + '</span>' +
        '</span>' +
        '<span class="card-arrow" aria-hidden="true">›</span>' +
      '</button>';
    }).join('');
  }

  // US1 : message d'erreur et bouton pour réessayer le chargement.
  function afficherErreurChargement() {
    compteur.textContent = '';
    resume.textContent = '';
    liste.innerHTML =
      '<div class="list-error" role="alert">' +
        '<p class="list-error-title">Les terrains ne peuvent pas être affichés.</p>' +
        '<p class="list-error-copy">Une erreur a empêché le chargement des données.</p>' +
        '<button class="retry-button" type="button" data-action="reessayer">Réessayer</button>' +
      '</div>';
  }

  // Une information absente ou vide n'est jamais inventée : on l'indique clairement.
  function valeurOuIndisponible(valeur) {
    if (valeur === null || valeur === undefined || String(valeur).trim() === '') return 'Information non disponible';
    return valeur;
  }

  // Ajoute un choix par sport trouvé dans les données (le choix « Tous les sports » existe déjà).
  function remplirFiltreSport() {
    if (!filtres) return;
    const sports = filtres.listerSports(terrains);
    sports.forEach((sport) => {
      const option = document.createElement('option');
      option.value = sport;
      option.textContent = sport;
      filtreSport.appendChild(option);
    });
    filtreSport.disabled = sports.length === 0;
  }

  function normaliser(texte) {
    return String(texte).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr-CA');
  }

  function formaterSports(sports) {
    if (Array.isArray(sports)) return sports.length ? sports.join(', ') : 'Information non disponible';
    return sports || 'Information non disponible';
  }

  function echapper(texte) {
    return String(texte).replace(/[&<>"']/g, (caractere) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[caractere]);
  }
})();