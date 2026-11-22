import { useCallback } from "react";
import { Language, languages, useLanguage } from "./language";

const rows = `
Język aplikacji|App language|App-Sprache|Langue de l’application|Lingua dell’app|Idioma de la app|Gjuha e aplikacionit
Waluta|Currency|Währung|Devise|Valuta|Moneda|Monedha
Ustawienia|Settings|Einstellungen|Paramètres|Impostazioni|Ajustes|Cilësimet
Podsumowanie|Overview|Übersicht|Vue d’ensemble|Riepilogo|Resumen|Përmbledhje
Profil|Profile|Profil|Profil|Profilo|Perfil|Profili
Czat|Chat|Chat|Discussion|Chat|Chat|Biseda
Paragony|Receipts|Belege|Reçus|Ricevute|Recibos|Kuponët
Typ konta|Account type|Kontotyp|Type de compte|Tipo di conto|Tipo de cuenta|Lloji i llogarisë
Konto osobiste|Personal account|Privatkonto|Compte personnel|Conto personale|Cuenta personal|Llogari personale
Konto firmowe|Business account|Geschäftskonto|Compte professionnel|Conto aziendale|Cuenta empresarial|Llogari biznesi
Konto rodzinne|Family account|Familienkonto|Compte familial|Conto familiare|Cuenta familiar|Llogari familjare
Nowe konto osobiste|New personal account|Neues Privatkonto|Nouveau compte personnel|Nuovo conto personale|Nueva cuenta personal|Llogari e re personale
Nowe konto firmowe|New business account|Neues Geschäftskonto|Nouveau compte professionnel|Nuovo conto aziendale|Nueva cuenta empresarial|Llogari e re biznesi
Nowe konto rodzinne|New family account|Neues Familienkonto|Nouveau compte familial|Nuovo conto familiare|Nueva cuenta familiar|Llogari e re familjare
Twój prywatny budżet|Your personal budget|Dein persönliches Budget|Votre budget personnel|Il tuo budget personale|Tu presupuesto personal|Buxheti yt personal
Finanse firmy w jednym miejscu|Your business finances in one place|Deine Geschäftsfinanzen an einem Ort|Les finances de votre entreprise au même endroit|Le finanze aziendali in un unico posto|Las finanzas de tu empresa en un solo lugar|Financat e biznesit në një vend
Wspólny budżet domowy|A shared household budget|Ein gemeinsames Haushaltsbudget|Un budget commun pour le foyer|Un budget domestico condiviso|Un presupuesto familiar compartido|Buxhet i përbashkët familjar
Imię|First name|Vorname|Prénom|Nome|Nombre|Emri
Nazwa firmy|Business name|Firmenname|Nom de l’entreprise|Nome dell’azienda|Nombre de la empresa|Emri i biznesit
Nazwa rodziny|Family name|Familienname|Nom de la famille|Nome della famiglia|Nombre de la familia|Emri i familjes
np. Ania|e.g. Anna|z. B. Anna|p. ex. Anna|es. Anna|p. ej. Ana|p.sh. Ana
np. Studio Kwiaty|e.g. Bloom Studio|z. B. Blumenstudio|p. ex. Atelier Fleuri|es. Studio Fiori|p. ej. Estudio Floral|p.sh. Studio Lule
np. Rodzina Nowaków|e.g. The Smith family|z. B. Familie Müller|p. ex. Famille Martin|es. Famiglia Rossi|p. ej. Familia García|p.sh. Familja Hoxha
Saldo początkowe|Starting balance|Anfangssaldo|Solde initial|Saldo iniziale|Saldo inicial|Gjendja fillestare
Aktualny stan konta|Current balance|Aktueller Kontostand|Solde actuel|Saldo attuale|Saldo actual|Gjendja aktuale
Ile masz teraz na koncie|How much is in your account?|Wie viel ist aktuell auf deinem Konto?|Combien avez-vous sur votre compte ?|Quanto hai sul conto?|¿Cuánto tienes ahora en la cuenta?|Sa para ke tani në llogari?
Utwórz i przełącz|Create and switch|Erstellen und wechseln|Créer et ouvrir|Crea e passa al conto|Crear y cambiar|Krijo dhe kalo
Tworzenie konta…|Creating account…|Konto wird erstellt…|Création du compte…|Creazione del conto…|Creando la cuenta…|Duke krijuar llogarinë…
Zamknij formularz|Close form|Formular schließen|Fermer le formulaire|Chiudi il modulo|Cerrar formulario|Mbyll formularin
Wpisz co najmniej 2 znaki.|Enter at least 2 characters.|Gib mindestens 2 Zeichen ein.|Saisissez au moins 2 caractères.|Inserisci almeno 2 caratteri.|Introduce al menos 2 caracteres.|Shkruaj të paktën 2 karaktere.
Wpisz kwotę równą zero lub większą.|Enter an amount of zero or more.|Gib einen Betrag ab null ein.|Saisissez un montant supérieur ou égal à zéro.|Inserisci un importo pari o superiore a zero.|Introduce un importe igual o superior a cero.|Shkruaj një shumë zero ose më të madhe.
Wpisz dostępne środki. Możesz zacząć od zera.|Enter the amount available. You can start at zero.|Gib den verfügbaren Betrag ein. Du kannst bei null beginnen.|Saisissez vos fonds disponibles. Vous pouvez partir de zéro.|Inserisci i fondi disponibili. Puoi partire da zero.|Introduce los fondos disponibles. Puedes empezar desde cero.|Shkruaj fondet në dispozicion. Mund të nisësh nga zero.
Nie udało się utworzyć konta. Spróbuj ponownie.|Could not create the account. Try again.|Das Konto konnte nicht erstellt werden. Versuche es erneut.|Impossible de créer le compte. Réessayez.|Impossibile creare il conto. Riprova.|No se pudo crear la cuenta. Inténtalo de nuevo.|Llogaria nuk u krijua. Provo përsëri.
Dodaj ten typ konta|Add this account type|Diesen Kontotyp hinzufügen|Ajouter ce type de compte|Aggiungi questo tipo di conto|Añadir este tipo de cuenta|Shto këtë lloj llogarie
Aktywne|Active|Aktiv|Actif|Attivo|Activa|Aktive
Przełącz|Switch|Wechseln|Changer|Passa al conto|Cambiar|Kalo
Chmura ·|Cloud ·|Cloud ·|Cloud ·|Cloud ·|Nube ·|Reja ·
Wyloguj|Sign out|Abmelden|Se déconnecter|Esci|Cerrar sesión|Dil
Zaloguj się / załóż konto|Sign in / create an account|Anmelden / Konto erstellen|Se connecter / créer un compte|Accedi / crea un account|Iniciar sesión / crear una cuenta|Hyr / krijo llogari
Powiększ|Zoom in|Vergrößern|Agrandir|Ingrandisci|Ampliar|Zmadho
Powiąż budżet z chmurą|Link budget to the cloud|Budget mit der Cloud verbinden|Associer le budget au cloud|Collega il budget al cloud|Vincular presupuesto a la nube|Lidh buxhetin me renë
Kolor aplikacji|App color|App-Farbe|Couleur de l’application|Colore dell’app|Color de la app|Ngjyra e aplikacionit
Pomoc i informacje|Help and information|Hilfe und Informationen|Aide et informations|Aiuto e informazioni|Ayuda e información|Ndihmë dhe informacion
Zgłoś uwagę|Report an issue|Problem melden|Signaler un problème|Segnala un problema|Informar de un problema|Raporto një problem
Napisz, jeśli coś nie działa|Tell us if something is broken|Sag uns, wenn etwas nicht funktioniert|Prévenez-nous si quelque chose ne fonctionne pas|Scrivici se qualcosa non funziona|Avísanos si algo no funciona|Na shkruaj nëse diçka nuk funksionon
Pomysł na ulepszenie|Suggest an improvement|Verbesserung vorschlagen|Suggérer une amélioration|Suggerisci un miglioramento|Sugerir una mejora|Sugjero një përmirësim
Napisz, czego brakuje|Tell us what’s missing|Sag uns, was fehlt|Dites-nous ce qui manque|Dicci cosa manca|Dinos qué falta|Na trego çfarë mungon
Polityka prywatności|Privacy policy|Datenschutzerklärung|Politique de confidentialité|Informativa sulla privacy|Política de privacidad|Politika e privatësisë
Jak przetwarzamy dane|How we process data|Wie wir Daten verarbeiten|Comment nous traitons les données|Come trattiamo i dati|Cómo tratamos los datos|Si i përpunojmë të dhënat
Postaw kawę|Buy me a coffee|Spendiere mir einen Kaffee|Offrez-moi un café|Offrimi un caffè|Invítame a un café|Më qeras me një kafe
Wersja|Version|Version|Version|Versione|Versión|Versioni
Stworzone z ❤️ przez|Made with ❤️ by|Mit ❤️ erstellt von|Créé avec ❤️ par|Creato con ❤️ da|Creado con ❤️ por|Krijuar me ❤️ nga
Mam już konto — zaloguj mnie|I already have an account — sign in|Ich habe bereits ein Konto – anmelden|J’ai déjà un compte — me connecter|Ho già un account — accedi|Ya tengo una cuenta — iniciar sesión|Kam llogari — hyr
Jak liczysz?|How do you budget?|Wie planst du dein Budget?|Comment gérez-vous votre budget ?|Come gestisci il budget?|¿Cómo gestionas tu presupuesto?|Si e menaxhon buxhetin?
Pieniądze lubią porządek|Get your money in order|Bring Ordnung in deine Finanzen|Organisez vos finances|Metti in ordine le tue finanze|Pon en orden tus finanzas|Organizo financat e tua
Kto dzieli ten dach?|Who shares this home?|Wer wohnt hier zusammen?|Qui partage ce foyer ?|Chi vive in questa casa?|¿Quién comparte este hogar?|Kush jeton në këtë shtëpi?
Kto kręci firmą?|Who’s on the team?|Wer gehört zum Team?|Qui fait partie de l’équipe ?|Chi fa parte del team?|¿Quién forma parte del equipo?|Kush është në ekip?
Zapisuję…|Saving…|Wird gespeichert…|Enregistrement…|Salvataggio…|Guardando…|Duke ruajtur…
Dalej, do ludzi|Next: add people|Weiter: Personen hinzufügen|Suivant : ajouter des personnes|Avanti: aggiungi persone|Siguiente: añadir personas|Vazhdo: shto persona
Zaczynamy liczyć|Start budgeting|Budget starten|Commencer|Inizia a pianificare|Empezar|Fillo me buxhetin
Nie udało się|Something went wrong|Das hat nicht geklappt|Une erreur est survenue|Qualcosa è andato storto|Algo salió mal|Diçka shkoi keq
Nie zapisano profilu.|The profile could not be saved.|Das Profil konnte nicht gespeichert werden.|Impossible d’enregistrer le profil.|Impossibile salvare il profilo.|No se pudo guardar el perfil.|Profili nuk u ruajt.
Anuluj|Cancel|Abbrechen|Annuler|Annulla|Cancelar|Anulo
Wybierz|Select|Auswählen|Choisir|Seleziona|Seleccionar|Zgjidh
Zamknij|Close|Schließen|Fermer|Chiudi|Cerrar|Mbyll
Zapisz|Save|Speichern|Enregistrer|Salva|Guardar|Ruaj
Zapisz zmiany|Save changes|Änderungen speichern|Enregistrer les modifications|Salva modifiche|Guardar cambios|Ruaj ndryshimet
Edytuj|Edit|Bearbeiten|Modifier|Modifica|Editar|Ndrysho
Usuń|Delete|Löschen|Supprimer|Elimina|Eliminar|Fshi
Zmień|Change|Ändern|Changer|Cambia|Cambiar|Ndrysho
Dodaj|Add|Hinzufügen|Ajouter|Aggiungi|Añadir|Shto
Data|Date|Datum|Date|Data|Fecha|Data
Kwota|Amount|Betrag|Montant|Importo|Importe|Shuma
Nazwa (opcjonalnie)|Name (optional)|Name (optional)|Nom (facultatif)|Nome (facoltativo)|Nombre (opcional)|Emri (opsional)
Kategoria|Category|Kategorie|Catégorie|Categoria|Categoría|Kategoria
Wydatek|Expense|Ausgabe|Dépense|Spesa|Gasto|Shpenzim
Wpływ|Income|Einnahme|Revenu|Entrata|Ingreso|E ardhur
Wydatki|Expenses|Ausgaben|Dépenses|Spese|Gastos|Shpenzimet
Wpływy|Income|Einnahmen|Revenus|Entrate|Ingresos|Të ardhurat
Dzienny limit|Daily limit|Tageslimit|Limite quotidienne|Limite giornaliero|Límite diario|Kufiri ditor
Dzienny limit i oszczędności|Daily limit and savings|Tageslimit und Ersparnisse|Limite quotidienne et épargne|Limite giornaliero e risparmio|Límite diario y ahorro|Kufiri ditor dhe kursimet
Stan portfela|Wallet balance|Verfügbares Guthaben|Solde du portefeuille|Saldo del portafoglio|Saldo de la cartera|Gjendja e portofolit
Historia portfela|Wallet history|Guthabenverlauf|Historique du portefeuille|Cronologia del portafoglio|Historial de la cartera|Historiku i portofolit
Kredyty i pożyczki|Loans and credit|Kredite und Darlehen|Crédits et prêts|Crediti e prestiti|Créditos y préstamos|Kreditë dhe huatë
Cele|Goals|Ziele|Objectifs|Obiettivi|Objetivos|Synimet
Cel oszczędnościowy|Savings goal|Sparziel|Objectif d’épargne|Obiettivo di risparmio|Objetivo de ahorro|Synimi i kursimit
Nazwa celu|Goal name|Zielname|Nom de l’objectif|Nome dell’obiettivo|Nombre del objetivo|Emri i synimit
Kwota docelowa|Target amount|Zielbetrag|Montant cible|Importo obiettivo|Importe objetivo|Shuma e synuar
Dodaj cel|Add goal|Ziel hinzufügen|Ajouter un objectif|Aggiungi obiettivo|Añadir objetivo|Shto synim
Edytuj cel|Edit goal|Ziel bearbeiten|Modifier l’objectif|Modifica obiettivo|Editar objetivo|Ndrysho synimin
Porady|Tips|Tipps|Conseils|Consigli|Consejos|Këshilla
Symulacja|Simulation|Simulation|Simulation|Simulazione|Simulación|Simulimi
Wypłata|Salary|Gehalt|Salaire|Stipendio|Sueldo|Paga
Dla kogo|For whom|Für wen|Pour qui|Per chi|Para quién|Për kë
Wspólny|Shared|Gemeinsam|Commun|Condiviso|Compartido|I përbashkët
Moje sklepy|My shops|Meine Geschäfte|Mes magasins|I miei negozi|Mis tiendas|Dyqanet e mia
Dodaj sklep|Add shop|Geschäft hinzufügen|Ajouter un magasin|Aggiungi negozio|Añadir tienda|Shto dyqan
Nazwa sklepu|Shop name|Geschäftsname|Nom du magasin|Nome del negozio|Nombre de la tienda|Emri i dyqanit
Stałe wydatki|Recurring expenses|Regelmäßige Ausgaben|Dépenses récurrentes|Spese ricorrenti|Gastos recurrentes|Shpenzimet periodike
Stałe wpływy|Recurring income|Regelmäßige Einnahmen|Revenus récurrents|Entrate ricorrenti|Ingresos recurrentes|Të ardhurat periodike
Dodaj paragon|Add receipt|Beleg hinzufügen|Ajouter un reçu|Aggiungi ricevuta|Añadir recibo|Shto kupon
Zapisz paragon|Save receipt|Beleg speichern|Enregistrer le reçu|Salva ricevuta|Guardar recibo|Ruaj kuponin
Usuń paragon|Delete receipt|Beleg löschen|Supprimer le reçu|Elimina ricevuta|Eliminar recibo|Fshi kuponin
Edytuj paragon|Edit receipt|Beleg bearbeiten|Modifier le reçu|Modifica ricevuta|Editar recibo|Ndrysho kuponin
Wszystkie daty|All dates|Alle Daten|Toutes les dates|Tutte le date|Todas las fechas|Të gjitha datat
Wszystkie kategorie|All categories|Alle Kategorien|Toutes les catégories|Tutte le categorie|Todas las categorías|Të gjitha kategoritë
Wyczyść filtry|Clear filters|Filter löschen|Effacer les filtres|Cancella filtri|Borrar filtros|Pastro filtrat
Nowy temat|New topic|Neues Thema|Nouveau sujet|Nuovo argomento|Nuevo tema|Temë e re
Dodaj temat|Add topic|Thema hinzufügen|Ajouter un sujet|Aggiungi argomento|Añadir tema|Shto temë
Napisz do wątku…|Write a message…|Schreib eine Nachricht…|Écrivez un message…|Scrivi un messaggio…|Escribe un mensaje…|Shkruaj një mesazh…
Logowanie|Sign in|Anmelden|Connexion|Accedi|Iniciar sesión|Hyr
Nowe konto|New account|Neues Konto|Nouveau compte|Nuovo account|Nueva cuenta|Llogari e re
Nazwa użytkownika|Username|Benutzername|Nom d’utilisateur|Nome utente|Nombre de usuario|Emri i përdoruesit
Hasło|Password|Passwort|Mot de passe|Password|Contraseña|Fjalëkalimi
Powtórz hasło|Repeat password|Passwort wiederholen|Répétez le mot de passe|Ripeti la password|Repite la contraseña|Përsërit fjalëkalimin
Hasła nie są takie same|Passwords do not match|Die Passwörter stimmen nicht überein|Les mots de passe ne correspondent pas|Le password non coincidono|Las contraseñas no coinciden|Fjalëkalimet nuk përputhen
Kod zaproszenia (opcjonalnie)|Invitation code (optional)|Einladungscode (optional)|Code d’invitation (facultatif)|Codice di invito (facoltativo)|Código de invitación (opcional)|Kodi i ftesës (opsional)
Zmień dane logowania|Change sign-in details|Anmeldedaten ändern|Modifier les identifiants|Modifica le credenziali|Cambiar datos de acceso|Ndrysho të dhënat e hyrjes
Ustawienia konta|Account settings|Kontoeinstellungen|Paramètres du compte|Impostazioni del conto|Ajustes de la cuenta|Cilësimet e llogarisë
Tylko Ty i Twoje liczby|Just you and your numbers|Nur du und deine Zahlen|Vous et vos chiffres|Solo tu e i tuoi numeri|Solo tú y tus números|Vetëm ti dhe shifrat e tua
Jeden dach, jeden budżet|One home, one budget|Ein Zuhause, ein Budget|Un foyer, un budget|Una casa, un budget|Un hogar, un presupuesto|Një shtëpi, një buxhet
Firma bez chaosu w Excelu|Business finances without spreadsheet chaos|Unternehmensfinanzen ohne Tabellenchaos|Les finances de l’entreprise sans tableurs compliqués|Contabilità aziendale senza fogli di calcolo caotici|Finanzas de empresa sin hojas de cálculo caóticas|Financat e biznesit pa rrëmujë në tabela
Wybierz tempo: sam, z rodziną albo z zespołem. Na razie wszystko zostaje w telefonie.|Choose to budget alone, with family or with a team. For now, everything stays on your phone.|Plane allein, mit deiner Familie oder im Team. Vorerst bleibt alles auf deinem Telefon.|Gérez votre budget seul, en famille ou en équipe. Pour l’instant, tout reste sur votre téléphone.|Gestisci il budget da solo, in famiglia o in squadra. Per ora, tutto resta sul telefono.|Gestiona el presupuesto por tu cuenta, en familia o en equipo. Por ahora, todo queda en tu teléfono.|Menaxho buxhetin vetëm, me familjen ose me ekipin. Për momentin gjithçka mbetet në telefonin tënd.
Stan konta|Account balance|Kontostand|Solde du compte|Saldo del conto|Saldo de la cuenta|Gjendja e llogarisë
Podaj aktualny stan konta. Zero też wchodzi.|Enter your current balance. Zero is allowed.|Gib deinen aktuellen Kontostand ein. Null ist möglich.|Saisissez votre solde actuel. Vous pouvez saisir zéro.|Inserisci il saldo attuale. Puoi inserire zero.|Introduce el saldo actual. Puedes introducir cero.|Shkruaj gjendjen aktuale. Mund të vendosësh edhe zero.
Jeszcze imię|Name required|Name erforderlich|Nom requis|Nome obbligatorio|Falta el nombre|Kërkohet emri
Uzupełnij pole „{field}”.|Fill in the “{field}” field.|Fülle das Feld „{field}“ aus.|Renseignez le champ « {field} ».|Compila il campo «{field}».|Completa el campo «{field}».|Plotëso fushën «{field}».
Krok 2 z 2 ·|Step 2 of 2 ·|Schritt 2 von 2 ·|Étape 2 sur 2 ·|Passaggio 2 di 2 ·|Paso 2 de 2 ·|Hapi 2 nga 2 ·
np. 2450|e.g. 2450|z. B. 2450|p. ex. 2450|es. 2450|p. ej. 2450|p.sh. 2450
Sesja należy do aktywnego budżetu. Inne typy logujesz osobno po przełączeniu.|This session belongs to the active budget. Switch budgets to sign in to another account type.|Diese Sitzung gehört zum aktiven Budget. Wechsle das Budget, um dich für einen anderen Kontotyp anzumelden.|Cette session est liée au budget actif. Changez de budget pour vous connecter avec un autre type de compte.|Questa sessione appartiene al budget attivo. Cambia budget per accedere con un altro tipo di conto.|Esta sesión corresponde al presupuesto activo. Cambia de presupuesto para iniciar sesión con otro tipo de cuenta.|Ky sesion i përket buxhetit aktiv. Ndërro buxhetin për të hyrë në një lloj tjetër llogarie.
To konto nie jest jeszcze w chmurze. Zaloguj się albo załóż nowe — synchronizacja dotyczy tylko aktywnego typu.|This account isn’t in the cloud yet. Sign in or register to sync the active account type.|Dieses Konto ist noch nicht in der Cloud. Melde dich an oder registriere dich, um den aktiven Kontotyp zu synchronisieren.|Ce compte n’est pas encore dans le cloud. Connectez-vous ou inscrivez-vous pour synchroniser le type de compte actif.|Questo conto non è ancora nel cloud. Accedi o registrati per sincronizzare il tipo di conto attivo.|Esta cuenta aún no está en la nube. Inicia sesión o regístrate para sincronizar el tipo de cuenta activo.|Kjo llogari nuk është ende në re. Hyr ose regjistrohu për të sinkronizuar llojin aktiv të llogarisë.
Budżet w chmurze jest szyfrowany na telefonie (E2E). Serwer przechowuje tylko szyfrogram — bez kwot i nazw wpisów.|Your cloud budget is encrypted on your phone (E2E). The server only stores encrypted data.|Dein Cloud-Budget wird auf deinem Telefon verschlüsselt (E2E). Der Server speichert nur verschlüsselte Daten.|Votre budget cloud est chiffré sur votre téléphone (E2E). Le serveur conserve uniquement les données chiffrées.|Il budget nel cloud viene cifrato sul telefono (E2E). Il server conserva solo i dati cifrati.|Tu presupuesto en la nube se cifra en el teléfono (E2E). El servidor solo guarda los datos cifrados.|Buxheti në re enkriptohet në telefon (E2E). Serveri ruan vetëm të dhëna të enkriptuara.
Każdy typ to osobny budżet. Po przełączeniu możesz zalogować albo zarejestrować chmurę właśnie dla niego.|Each type has a separate budget. Switch to it to sign in or register for cloud sync.|Jeder Typ hat ein eigenes Budget. Wechsle dorthin, um dich für die Cloud-Synchronisierung anzumelden oder zu registrieren.|Chaque type a son propre budget. Sélectionnez-le pour vous connecter ou vous inscrire à la synchronisation cloud.|Ogni tipo ha un budget separato. Passa al conto per accedere o registrarti alla sincronizzazione cloud.|Cada tipo tiene su propio presupuesto. Cámbiate a él para iniciar sesión o registrarte en la sincronización con la nube.|Çdo lloj ka buxhet të veçantë. Kalo tek ai për të hyrë ose për t’u regjistruar për sinkronizimin në re.
Wybierz główny kolor. Zmieni się nagłówek, przyciski i akcenty w całej apce.|Choose a color for headers, buttons and accents throughout the app.|Wähle eine Farbe für Kopfzeilen, Schaltflächen und Akzente in der App.|Choisissez une couleur pour les en-têtes, les boutons et les accents dans l’application.|Scegli un colore per intestazioni, pulsanti e accenti nell’app.|Elige un color para encabezados, botones y detalles en toda la app.|Zgjidh një ngjyrë për titujt, butonat dhe elementet dalluese në aplikacion.
konto główne|main account|Hauptkonto|compte principal|conto principale|cuenta principal|llogaria kryesore
pracownik|employee|Mitarbeiter|employé|dipendente|empleado|punonjës
członek rodziny|family member|Familienmitglied|membre de la famille|familiare|familiar|anëtar i familjes
chmura|cloud|Cloud|cloud|cloud|nube|re
tylko telefon|on this phone only|nur auf diesem Telefon|sur ce téléphone uniquement|solo su questo telefono|solo en este teléfono|vetëm në këtë telefon
Nowe zobowiązanie|New loan|Neues Darlehen|Nouveau prêt|Nuovo prestito|Nuevo préstamo|Hua e re
Edytuj zobowiązanie|Edit loan|Darlehen bearbeiten|Modifier le prêt|Modifica prestito|Editar préstamo|Ndrysho huanë
Harmonogram spłaty|Repayment schedule|Tilgungsplan|Échéancier|Piano di rimborso|Calendario de pagos|Plani i shlyerjes
Dodaj zobowiązanie|Add loan|Darlehen hinzufügen|Ajouter un prêt|Aggiungi prestito|Añadir préstamo|Shto hua
Rata|Payment|Rate|Échéance|Rata|Cuota|Kësti
Pozostało:|Remaining:|Verbleibend:|Reste :|Rimanente:|Pendiente:|Mbetur:
Spłacono:|Repaid:|Getilgt:|Remboursé :|Rimborsato:|Pagado:|Shlyer:
Saldo|Balance|Saldo|Solde|Saldo|Saldo|Gjendja
Brak wydatków i wpływów w tym dniu|No expenses or income on this day|Keine Ausgaben oder Einnahmen an diesem Tag|Aucune dépense ni aucun revenu ce jour-là|Nessuna spesa o entrata in questo giorno|No hay gastos ni ingresos en este día|Nuk ka shpenzime ose të ardhura në këtë ditë
Nowy wydatek|New expense|Neue Ausgabe|Nouvelle dépense|Nuova spesa|Nuevo gasto|Shpenzim i ri
Sposób zapisu|Save method|Speichermethode|Mode d’enregistrement|Metodo di salvataggio|Método de guardado|Mënyra e ruajtjes
Poza planem wydatków|Outside the spending plan|Außerhalb des Ausgabenplans|Hors plan de dépenses|Fuori dal piano di spesa|Fuera del plan de gastos|Jashtë planit të shpenzimeve
Szukaj sklepu, kategorii, kwoty…|Search shops, categories or amounts…|Geschäfte, Kategorien oder Beträge suchen…|Rechercher un magasin, une catégorie ou un montant…|Cerca negozi, categorie o importi…|Busca tiendas, categorías o importes…|Kërko dyqane, kategori ose shuma…
Nic nie pasuje do filtrów.|No results match the filters.|Keine Ergebnisse entsprechen den Filtern.|Aucun résultat ne correspond aux filtres.|Nessun risultato corrisponde ai filtri.|No hay resultados para estos filtros.|Nuk ka rezultate për këta filtra.
Dzienny limit:|Daily limit:|Tageslimit:|Limite quotidienne :|Limite giornaliero:|Límite diario:|Kufiri ditor:
Zmień dzienny limit|Change daily limit|Tageslimit ändern|Modifier la limite quotidienne|Modifica il limite giornaliero|Cambiar límite diario|Ndrysho kufirin ditor
Zapisz limit|Save limit|Limit speichern|Enregistrer la limite|Salva limite|Guardar límite|Ruaj kufirin
Zapisz cel|Save goal|Ziel speichern|Enregistrer l’objectif|Salva obiettivo|Guardar objetivo|Ruaj synimin
Dostępne na dzień|Available per day|Pro Tag verfügbar|Disponible par jour|Disponibile al giorno|Disponible por día|Në dispozicion në ditë
Postęp w miesiącu|Monthly progress|Monatsfortschritt|Progression du mois|Andamento mensile|Progreso del mes|Ecuria mujore
Ranking rodziny|Family rankings|Familienrangliste|Classement familial|Classifica della famiglia|Clasificación familiar|Renditja familjare
Podsumowanie miesiąca|Monthly overview|Monatsübersicht|Bilan mensuel|Riepilogo del mese|Resumen mensual|Përmbledhja mujore
Dodaj stały wydatek|Add recurring expense|Regelmäßige Ausgabe hinzufügen|Ajouter une dépense récurrente|Aggiungi spesa ricorrente|Añadir gasto recurrente|Shto shpenzim periodik
Dodaj stały wpływ|Add recurring income|Regelmäßige Einnahme hinzufügen|Ajouter un revenu récurrent|Aggiungi entrata ricorrente|Añadir ingreso recurrente|Shto të ardhur periodike
Kategoria celu|Goal category|Zielkategorie|Catégorie de l’objectif|Categoria dell’obiettivo|Categoría del objetivo|Kategoria e synimit
Priorytet oszczędzania|Savings priority|Sparpriorität|Priorité d’épargne|Priorità di risparmio|Prioridad de ahorro|Përparësia e kursimit
Koniec spłaty|Repayment end|Tilgungsende|Fin du remboursement|Fine rimborso|Fin del pago|Fundi i shlyerjes
Oblicz ratę|Calculate payment|Rate berechnen|Calculer la mensualité|Calcola rata|Calcular cuota|Llogarit këstin
Oprocentowanie nominalne (%)|Nominal interest rate (%)|Nominalzinssatz (%)|Taux d’intérêt nominal (%)|Tasso d’interesse nominale (%)|Tipo de interés nominal (%)|Norma nominale e interesit (%)
Gdy dołączasz do rodziny lub firmy|When joining a family or business|Beim Beitritt zu einer Familie oder Firma|Pour rejoindre une famille ou une entreprise|Per unirti a una famiglia o a un’azienda|Si te unes a una familia o empresa|Kur bashkohesh me një familje ose biznes
Klucz ręczny|Manual key|Manueller Schlüssel|Clé manuelle|Chiave manuale|Clave manual|Çelësi manual
Kod z aplikacji|Code from the app|Code aus der App|Code de l’application|Codice dall’app|Código de la aplicación|Kodi nga aplikacioni
Historia|History|Verlauf|Historique|Cronologia|Historial|Historiku
Historia wydatków|Expense history|Ausgabenverlauf|Historique des dépenses|Cronologia delle spese|Historial de gastos|Historiku i shpenzimeve
Temat|Topic|Thema|Sujet|Argomento|Tema|Tema
Plan osiągnięcia celu|Goal plan|Zielplan|Plan pour atteindre l’objectif|Piano per raggiungere l’obiettivo|Plan para alcanzar el objetivo|Plani për arritjen e synimit
Cel i oszczędności|Goal and savings|Ziel und Ersparnisse|Objectif et épargne|Obiettivo e risparmi|Objetivo y ahorro|Synimi dhe kursimet
Nazwa|Name|Name|Nom|Nome|Nombre|Emri
Dodaj bliskich z imieniem i dziennym saldem. Zaprosisz ich do apki później.|Add family members and set their daily limits. You can invite them to the app later.|Füge Familienmitglieder mit ihrem Tageslimit hinzu. Du kannst sie später in die App einladen.|Ajoutez vos proches et leurs limites quotidiennes. Vous pourrez les inviter dans l’application plus tard.|Aggiungi i familiari e i loro limiti giornalieri. Potrai invitarli nell’app in seguito.|Añade a tus familiares y sus límites diarios. Puedes invitarlos a la app más adelante.|Shto familjarët dhe kufijtë e tyre ditorë. Mund t’i ftosh më vonë në aplikacion.
Lista pracowników i wypłat. Edytujesz to w każdej chwili.|Add employees and salaries. You can edit them at any time.|Füge Mitarbeitende und Gehälter hinzu. Du kannst sie jederzeit bearbeiten.|Ajoutez les employés et leurs salaires. Vous pourrez les modifier à tout moment.|Aggiungi dipendenti e stipendi. Potrai modificarli in qualsiasi momento.|Añade empleados y sueldos. Puedes modificarlos en cualquier momento.|Shto punonjësit dhe pagat. Mund t’i ndryshosh në çdo kohë.
Członkowie rodziny|Family members|Familienmitglieder|Membres de la famille|Familiari|Familiares|Anëtarët e familjes
Pracownicy|Employees|Mitarbeitende|Employés|Dipendenti|Empleados|Punonjësit
Dodaj członka rodziny|Add family member|Familienmitglied hinzufügen|Ajouter un membre de la famille|Aggiungi familiare|Añadir familiar|Shto anëtar të familjes
Dodaj pracownika|Add employee|Mitarbeiter hinzufügen|Ajouter un employé|Aggiungi dipendente|Añadir empleado|Shto punonjës
Nie dodano jeszcze członków rodziny|No family members yet|Noch keine Familienmitglieder|Aucun membre de la famille|Nessun familiare|Todavía no hay familiares|Nuk ka ende anëtarë të familjes
Nie dodano jeszcze pracowników|No employees yet|Noch keine Mitarbeitenden|Aucun employé|Nessun dipendente|Todavía no hay empleados|Nuk ka ende punonjës
Limit|Limit|Limit|Limite|Limite|Límite|Kufiri
/ dzień|/ day|/ Tag|/ jour|/ giorno|/ día|/ ditë
/ miesiąc|/ month|/ Monat|/ mois|/ mese|/ mes|/ muaj
/ mies.|/ mo.|/ Mon.|/ mois|/ mese|/ mes|/ muaj
Dzisiaj|Today|Heute|Aujourd’hui|Oggi|Hoy|Sot
Wczoraj|Yesterday|Gestern|Hier|Ieri|Ayer|Dje
Wydano:|Spent:|Ausgegeben:|Dépensé :|Speso:|Gastado:|Shpenzuar:
Odłożone:|Saved:|Gespart:|Épargné :|Risparmiato:|Ahorrado:|Kursyer:
Pierwsza rata|First payment|Erste Rate|Première échéance|Prima rata|Primera cuota|Kësti i parë
Sposób spłaty|Repayment method|Tilgungsmethode|Mode de remboursement|Metodo di rimborso|Método de pago|Mënyra e shlyerjes
Spłata do|Repay by|Tilgung bis|Rembourser avant le|Rimborsa entro|Pagar antes del|Shlyej deri më
Okres spłaty (miesiące)|Repayment term (months)|Laufzeit (Monate)|Durée de remboursement (mois)|Durata del rimborso (mesi)|Plazo de pago (meses)|Afati i shlyerjes (muaj)
Oprocentowanie (%)|Interest rate (%)|Zinssatz (%)|Taux d’intérêt (%)|Tasso di interesse (%)|Tipo de interés (%)|Norma e interesit (%)
Kategoria zobowiązania|Loan category|Darlehenskategorie|Catégorie du prêt|Categoria del prestito|Categoría del préstamo|Kategoria e huasë
Nazwa zobowiązania|Loan name|Darlehensname|Nom du prêt|Nome del prestito|Nombre del préstamo|Emri i huasë
Prowizje i ubezpieczenie|Fees and insurance|Gebühren und Versicherung|Frais et assurance|Commissioni e assicurazione|Comisiones y seguro|Tarifat dhe sigurimi
Rata do sprawdzenia (opcjonalnie)|Payment to assess (optional)|Zu prüfende Rate (optional)|Mensualité à évaluer (facultatif)|Rata da valutare (facoltativo)|Cuota por evaluar (opcional)|Kësti për vlerësim (opsional)
Zapłacona|Paid|Bezahlt|Payée|Pagata|Pagada|Paguar
Pominięta|Skipped|Übersprungen|Ignorée|Saltata|Omitida|Anashkaluar
Zaksięguj ratę|Record payment|Rate verbuchen|Enregistrer le paiement|Registra rata|Registrar cuota|Regjistro këstin
Pomiń|Skip|Überspringen|Passer|Salta|Omitir|Anashkalo
Cofnij spłatę|Undo payment|Zahlung rückgängig machen|Annuler le paiement|Annulla pagamento|Deshacer pago|Zhbëj pagesën
Cofnij pominięcie|Undo skip|Überspringen rückgängig machen|Annuler le report|Annulla salto|Deshacer omisión|Zhbëj anashkalimin
Dodaj nadpłatę|Add extra payment|Sondertilgung hinzufügen|Ajouter un remboursement anticipé|Aggiungi versamento extra|Añadir pago extra|Shto pagesë shtesë
Zmień oprocentowanie|Change interest rate|Zinssatz ändern|Modifier le taux d’intérêt|Modifica tasso d’interesse|Cambiar tipo de interés|Ndrysho normën e interesit
Rata z umowy|Contractual payment|Vertragliche Rate|Mensualité contractuelle|Rata contrattuale|Cuota contractual|Kësti i kontratës
Numer raty|Payment number|Ratennummer|Numéro d’échéance|Numero della rata|Número de cuota|Numri i këstit
Data płatności|Payment date|Zahlungsdatum|Date de paiement|Data del pagamento|Fecha de pago|Data e pagesës
Nadpłaty|Extra payments|Sondertilgungen|Remboursements anticipés|Versamenti extra|Pagos extra|Pagesat shtesë
Cofnij nadpłatę|Undo extra payment|Sondertilgung rückgängig machen|Annuler le remboursement anticipé|Annulla versamento extra|Deshacer pago extra|Zhbëj pagesën shtesë
Łączne zobowiązania|Total debt|Gesamtschulden|Dette totale|Debito totale|Deuda total|Borxhi i përgjithshëm
Dodaj pierwsze zobowiązanie|Add your first loan|Erstes Darlehen hinzufügen|Ajouter votre premier prêt|Aggiungi il primo prestito|Añade tu primer préstamo|Shto huanë e parë
Zobowiązanie jest niedostępne.|This loan is unavailable.|Dieses Darlehen ist nicht verfügbar.|Ce prêt n’est pas disponible.|Questo prestito non è disponibile.|Este préstamo no está disponible.|Kjo hua nuk është e disponueshme.
Zalogowany jako|Signed in as|Angemeldet als|Connecté en tant que|Accesso come|Sesión iniciada como|Ke hyrë si
Ustaw aktualny stan konta|Set current balance|Aktuellen Kontostand festlegen|Définir le solde actuel|Imposta il saldo attuale|Establecer saldo actual|Vendos gjendjen aktuale
Zapisz stan konta|Save balance|Kontostand speichern|Enregistrer le solde|Salva il saldo|Guardar saldo|Ruaj gjendjen
Kalkulator i harmonogramy spłat|Calculator and repayment schedules|Rechner und Tilgungspläne|Calculateur et échéanciers|Calcolatore e piani di rimborso|Calculadora y calendarios de pagos|Llogaritësi dhe planet e shlyerjes
Nie dodano jeszcze stałych wydatków|No recurring expenses yet|Noch keine regelmäßigen Ausgaben|Aucune dépense récurrente|Nessuna spesa ricorrente|Aún no hay gastos recurrentes|Nuk ka ende shpenzime periodike
Nie dodano jeszcze stałych wpływów|No recurring income yet|Noch keine regelmäßigen Einnahmen|Aucun revenu récurrent|Nessuna entrata ricorrente|Aún no hay ingresos recurrentes|Nuk ka ende të ardhura periodike
Nie dodano jeszcze własnych sklepów|No shops added yet|Noch keine Geschäfte hinzugefügt|Aucun magasin ajouté|Nessun negozio aggiunto|Aún no hay tiendas añadidas|Nuk është shtuar ende asnjë dyqan
Informacje o sklepach|About shops|Informationen zu Geschäften|À propos des magasins|Informazioni sui negozi|Acerca de las tiendas|Rreth dyqaneve
O liście sklepów|About the shop list|Über die Geschäftsliste|À propos de la liste de magasins|Informazioni sull’elenco dei negozi|Acerca de la lista de tiendas|Rreth listës së dyqaneve
Zamknij informacje|Close information|Informationen schließen|Fermer les informations|Chiudi informazioni|Cerrar información|Mbyll informacionin
Kategorie w tym miesiącu|Categories this month|Kategorien dieses Monats|Catégories du mois|Categorie del mese|Categorías de este mes|Kategoritë e këtij muaji
Brak wydatków w tym miesiącu.|No expenses this month.|Keine Ausgaben in diesem Monat.|Aucune dépense ce mois-ci.|Nessuna spesa questo mese.|No hay gastos este mes.|Nuk ka shpenzime këtë muaj.
Brak operacji w tej kategorii.|No transactions in this category.|Keine Buchungen in dieser Kategorie.|Aucune opération dans cette catégorie.|Nessuna operazione in questa categoria.|No hay operaciones en esta categoría.|Nuk ka transaksione në këtë kategori.
Podium rodziny|Family leaderboard|Familienbestenliste|Palmarès familial|Podio della famiglia|Podio familiar|Podiumi i familjes
Pokaż wcześniejsze dni|Show earlier days|Frühere Tage anzeigen|Afficher les jours précédents|Mostra giorni precedenti|Mostrar días anteriores|Shfaq ditët e mëparshme
Brak zapisów w historii portfela.|No wallet history yet.|Noch kein Guthabenverlauf.|Aucun historique du portefeuille.|Nessuna cronologia del portafoglio.|Aún no hay historial de la cartera.|Nuk ka ende historik të portofolit.
Puste pole|Empty field|Leeres Feld|Champ vide|Campo vuoto|Campo vacío|Fushë bosh
Ponów|Retry|Erneut versuchen|Réessayer|Riprova|Reintentar|Provo përsëri
Jedzenie|Food|Lebensmittel|Alimentation|Alimentari|Alimentación|Ushqimi
Transport|Transport|Verkehr|Transport|Trasporti|Transporte|Transporti
Mieszkanie|Housing|Wohnen|Logement|Abitazione|Vivienda|Banimi
Rachunki|Bills|Rechnungen|Factures|Bollette|Facturas|Faturat
Zdrowie|Health|Gesundheit|Santé|Salute|Salud|Shëndeti
Rozrywka|Entertainment|Freizeit|Loisirs|Svago|Entretenimiento|Argëtimi
Zakupy|Shopping|Einkäufe|Achats|Acquisti|Compras|Blerjet
Edukacja|Education|Bildung|Éducation|Istruzione|Educación|Arsimi
Ubrania|Clothing|Kleidung|Vêtements|Abbigliamento|Ropa|Veshjet
Inne|Other|Sonstiges|Autre|Altro|Otros|Të tjera
Premia|Bonus|Bonus|Prime|Premio|Bonificación|Bonusi
Prezent|Gift|Geschenk|Cadeau|Regalo|Regalo|Dhurata
Zwrot|Refund|Erstattung|Remboursement|Rimborso|Reembolso|Rimbursimi
Inwestycje|Investments|Investitionen|Investissements|Investimenti|Inversiones|Investimet
Wakacje|Vacation|Urlaub|Vacances|Vacanze|Vacaciones|Pushimet
Elektronika|Electronics|Elektronik|Électronique|Elettronica|Electrónica|Elektronika
Samochód|Car|Auto|Voiture|Auto|Coche|Makina
Dom|Home|Zuhause|Maison|Casa|Hogar|Shtëpia
Rezerwa|Reserve|Rücklage|Réserve|Riserva|Reserva|Rezerva
Nowy wpływ|New income|Neue Einnahme|Nouveau revenu|Nuova entrata|Nuevo ingreso|E ardhur e re
Poprzedni|Previous|Zurück|Précédent|Precedente|Anterior|I mëparshmi
Następny|Next|Weiter|Suivant|Successivo|Siguiente|Tjetri
Niski|Low|Niedrig|Faible|Bassa|Baja|I ulët
Standardowy|Normal|Normal|Normale|Normale|Normal|Normal
Wysoki|High|Hoch|Élevée|Alta|Alta|I lartë
Uzupełnij dane|Complete the details|Angaben ergänzen|Complétez les informations|Completa i dati|Completa los datos|Plotëso të dhënat
Podaj imię.|Enter your first name.|Gib deinen Vornamen ein.|Saisissez votre prénom.|Inserisci il tuo nome.|Introduce tu nombre.|Shkruaj emrin tënd.
Nazwa użytkownika musi mieć co najmniej 3 znaki.|Your username must have at least 3 characters.|Der Benutzername muss mindestens 3 Zeichen lang sein.|Le nom d’utilisateur doit comporter au moins 3 caractères.|Il nome utente deve contenere almeno 3 caratteri.|El nombre de usuario debe tener al menos 3 caracteres.|Emri i përdoruesit duhet të ketë të paktën 3 karaktere.
Podaj prawidłowy adres e-mail.|Enter a valid email address.|Gib eine gültige E-Mail-Adresse ein.|Saisissez une adresse e-mail valide.|Inserisci un indirizzo e-mail valido.|Introduce una dirección de correo válida.|Shkruaj një adresë të vlefshme emaili.
Hasło musi mieć co najmniej 8 znaków.|Your password must have at least 8 characters.|Das Passwort muss mindestens 8 Zeichen lang sein.|Le mot de passe doit comporter au moins 8 caractères.|La password deve contenere almeno 8 caratteri.|La contraseña debe tener al menos 8 caracteres.|Fjalëkalimi duhet të ketë të paktën 8 karaktere.
Hasła nie są takie same.|Passwords do not match.|Die Passwörter stimmen nicht überein.|Les mots de passe ne correspondent pas.|Le password non coincidono.|Las contraseñas no coinciden.|Fjalëkalimet nuk përputhen.
Podaj nazwę użytkownika i hasło (min. 8 znaków).|Enter your username and password (at least 8 characters).|Gib deinen Benutzernamen und dein Passwort ein (mindestens 8 Zeichen).|Saisissez votre nom d’utilisateur et votre mot de passe (8 caractères minimum).|Inserisci nome utente e password (almeno 8 caratteri).|Introduce tu nombre de usuario y contraseña (mínimo 8 caracteres).|Shkruaj emrin e përdoruesit dhe fjalëkalimin (të paktën 8 karaktere).
Sprawdź dane i połączenie z serwerem.|Check your details and server connection.|Überprüfe deine Angaben und die Serververbindung.|Vérifiez vos identifiants et la connexion au serveur.|Verifica i dati e la connessione al server.|Comprueba los datos y la conexión con el servidor.|Kontrollo të dhënat dhe lidhjen me serverin.
Nieprawidłowy kod 2FA.|Invalid two-factor code.|Ungültiger Zwei-Faktor-Code.|Code de vérification à deux facteurs invalide.|Codice a due fattori non valido.|Código de verificación en dos pasos incorrecto.|Kodi i verifikimit me dy faktorë është i pavlefshëm.
Zamek na budżet|Secure your budget|Budget schützen|Sécurisez votre budget|Proteggi il tuo budget|Protege tu presupuesto|Mbro buxhetin tënd
Sześć cyfr i jesteś w środku|Enter your six-digit code|Gib deinen sechsstelligen Code ein|Saisissez votre code à six chiffres|Inserisci il codice a sei cifre|Introduce tu código de seis dígitos|Shkruaj kodin me gjashtë shifra
Wejdź do swoich liczb|Sign in to your budget|Melde dich bei deinem Budget an|Connectez-vous à votre budget|Accedi al tuo budget|Accede a tu presupuesto|Hyr në buxhetin tënd
Zeskanuj kod aplikacją Authenticator. Potem ten zamek otworzy tylko Twój telefon.|Scan the code with an authenticator app. You’ll use it to verify your sign-ins.|Scanne den Code mit einer Authenticator-App. Damit bestätigst du deine Anmeldungen.|Scannez le code avec une application d’authentification. Elle servira à vérifier vos connexions.|Scansiona il codice con un’app di autenticazione. Ti servirà per verificare gli accessi.|Escanea el código con una app de autenticación. La usarás para verificar tus inicios de sesión.|Skano kodin me një aplikacion autentikimi. Do ta përdorësh për të verifikuar hyrjet.
Kod zmienia się co 30 sekund. Wpisz ten, który widzisz teraz.|The code changes every 30 seconds. Enter the one shown now.|Der Code ändert sich alle 30 Sekunden. Gib den aktuell angezeigten Code ein.|Le code change toutes les 30 secondes. Saisissez celui affiché actuellement.|Il codice cambia ogni 30 secondi. Inserisci quello visualizzato ora.|El código cambia cada 30 segundos. Introduce el que aparece ahora.|Kodi ndryshon çdo 30 sekonda. Shkruaj kodin që shfaqet tani.
Jedno hasło i 2FA — dla Ciebie, rodziny albo firmy.|Sign in with your password and two-factor authentication.|Melde dich mit deinem Passwort und Zwei-Faktor-Authentifizierung an.|Connectez-vous avec votre mot de passe et l’authentification à deux facteurs.|Accedi con la password e l’autenticazione a due fattori.|Inicia sesión con tu contraseña y la autenticación en dos pasos.|Hyr me fjalëkalimin dhe autentikimin me dy faktorë.
Załóż konto albo wejdź kodem zaproszenia do budżetu rodziny lub firmy.|Create an account or use an invitation code to join a family or business budget.|Erstelle ein Konto oder tritt mit einem Einladungscode einem Familien- oder Geschäftsbudget bei.|Créez un compte ou utilisez un code d’invitation pour rejoindre un budget familial ou professionnel.|Crea un account o usa un codice d’invito per unirti a un budget familiare o aziendale.|Crea una cuenta o usa un código de invitación para unirte a un presupuesto familiar o empresarial.|Krijo llogari ose përdor një kod ftese për t’iu bashkuar buxhetit të një familjeje ose biznesi.
Otwórz budżet|Open budget|Budget öffnen|Ouvrir le budget|Apri budget|Abrir presupuesto|Hap buxhetin
Załóż konto|Create an account|Konto erstellen|Créer un compte|Crea un account|Crear una cuenta|Krijo llogari
Potwierdź kod|Confirm code|Code bestätigen|Confirmer le code|Conferma codice|Confirmar código|Konfirmo kodin
Nie udało się zapisać|Could not save|Speichern fehlgeschlagen|Échec de l’enregistrement|Impossibile salvare|No se pudo guardar|Nuk u ruajt
Spróbuj zapisać jeszcze raz.|Try saving again.|Versuche erneut zu speichern.|Réessayez d’enregistrer.|Riprova a salvare.|Intenta guardar de nuevo.|Provo ta ruash përsëri.
Usunąć paragon?|Delete receipt?|Beleg löschen?|Supprimer le reçu ?|Eliminare la ricevuta?|¿Eliminar el recibo?|Ta fshij kuponin?
Zdjęcie zniknie z wydatku i z zakładki Paragony.|The photo will be removed from the expense and the Receipts tab.|Das Foto wird aus der Ausgabe und dem Bereich „Belege“ entfernt.|La photo sera retirée de la dépense et de l’onglet Reçus.|La foto verrà rimossa dalla spesa e dalla scheda Ricevute.|La foto se eliminará del gasto y de la pestaña Recibos.|Fotoja do të hiqet nga shpenzimi dhe nga skeda e kuponëve.
Zdjęcie zniknie z telefonu i z rodzinnego budżetu.|The photo will be removed from your phone and the family budget.|Das Foto wird vom Telefon und aus dem Familienbudget entfernt.|La photo sera supprimée du téléphone et du budget familial.|La foto verrà rimossa dal telefono e dal budget familiare.|La foto se eliminará del teléfono y del presupuesto familiar.|Fotoja do të hiqet nga telefoni dhe nga buxheti familjar.
Ten miesiąc|This month|Dieser Monat|Ce mois-ci|Questo mese|Este mes|Këtë muaj
Tu zbierają się zdjęcia paragonów. Dodaj pierwsze plusem na dole albo przy wydatku w Podsumowaniu.|Receipt photos appear here. Tap the plus below or add one to an expense in History.|Belegfotos erscheinen hier. Tippe unten auf Plus oder füge ein Foto zu einer Ausgabe im Verlauf hinzu.|Les photos des reçus apparaissent ici. Appuyez sur le bouton plus ou ajoutez-en une à une dépense dans l’historique.|Le foto delle ricevute appaiono qui. Tocca il pulsante più o aggiungine una a una spesa nella cronologia.|Aquí aparecen las fotos de los recibos. Pulsa el botón más o añade una a un gasto en el historial.|Fotot e kuponëve shfaqen këtu. Prek butonin plus ose shto një foto te një shpenzim në historik.
Nie udało się otworzyć|Could not open|Öffnen fehlgeschlagen|Impossible d’ouvrir|Impossibile aprire|No se pudo abrir|Nuk u hap
Nie powiązano budżetu z chmurą.|The budget could not be linked to the cloud.|Das Budget konnte nicht mit der Cloud verbunden werden.|Impossible d’associer le budget au cloud.|Impossibile collegare il budget al cloud.|No se pudo vincular el presupuesto a la nube.|Buxheti nuk u lidh me renë.
Dzienny cel i oszczędności|Daily goal and savings|Tagesziel und Ersparnisse|Objectif quotidien et épargne|Obiettivo giornaliero e risparmio|Objetivo diario y ahorro|Synimi ditor dhe kursimet
Cel i oszczędności rodziny|Family goal and savings|Familienziel und Ersparnisse|Objectif familial et épargne|Obiettivo familiare e risparmi|Objetivo familiar y ahorro|Synimi familjar dhe kursimet
Ustaw limit i sprawdź, ile możesz odłożyć.|Set a limit and see how much you can save.|Lege ein Limit fest und sieh, wie viel du sparen kannst.|Fixez une limite et voyez combien vous pouvez épargner.|Imposta un limite e scopri quanto puoi risparmiare.|Fija un límite y comprueba cuánto puedes ahorrar.|Vendos një kufi dhe shiko sa mund të kursesh.
Podaj, ile masz teraz na koncie. Kolejne wydatki i wpływy same to ruszają.|Enter your current balance. New expenses and income will update it automatically.|Gib deinen aktuellen Kontostand ein. Neue Ausgaben und Einnahmen aktualisieren ihn automatisch.|Saisissez votre solde actuel. Il sera mis à jour automatiquement avec les nouvelles dépenses et recettes.|Inserisci il saldo attuale. Le nuove spese ed entrate lo aggiorneranno automaticamente.|Introduce tu saldo actual. Los ingresos y gastos nuevos lo actualizarán automáticamente.|Shkruaj gjendjen aktuale. Shpenzimet dhe të ardhurat e reja do ta përditësojnë automatikisht.
Zamknij edycję stanu konta|Close balance editor|Kontostandbearbeitung schließen|Fermer la modification du solde|Chiudi modifica del saldo|Cerrar edición del saldo|Mbyll ndryshimin e gjendjes
Zaktualizowano|Updated|Aktualisiert|Mis à jour|Aggiornato|Actualizado|Përditësuar
Po dzisiejszym dniu zostanie|Remaining after today|Verbleibend nach heute|Reste après aujourd’hui|Rimanenza dopo oggi|Saldo restante después de hoy|Gjendja pas ditës së sotme
Po tym dniu zostanie|Remaining after this day|Verbleibend nach diesem Tag|Reste après cette journée|Rimanenza dopo questo giorno|Saldo restante después de ese día|Gjendja pas kësaj dite
Ogólny|General|Allgemein|Général|Generale|General|Të përgjithshme
Koszty|Costs|Kosten|Coûts|Costi|Costes|Kostot
Przychody|Revenue|Umsatz|Recettes|Ricavi|Ingresos|Të ardhurat
Jeszcze cisza. Napisz pierwsze zdanie.|No messages yet. Start the conversation.|Noch keine Nachrichten. Starte die Unterhaltung.|Aucun message pour le moment. Lancez la discussion.|Ancora nessun messaggio. Inizia la conversazione.|Aún no hay mensajes. Inicia la conversación.|Nuk ka ende mesazhe. Fillo bisedën.
Rozmowy w wątkach. Z czatu od razu wrzucisz wydatek albo wpływ do budżetu.|Keep conversations in threads and add expenses or income to your budget from chat.|Führe Unterhaltungen in Themen und füge Ausgaben oder Einnahmen direkt aus dem Chat hinzu.|Discutez par sujet et ajoutez des dépenses ou des revenus au budget depuis le chat.|Organizza le conversazioni per argomento e aggiungi spese o entrate al budget dalla chat.|Organiza las conversaciones por temas y añade gastos o ingresos al presupuesto desde el chat.|Organizo bisedat sipas temave dhe shto shpenzime ose të ardhura në buxhet nga biseda.
Zaplanowany wydatek|Planned expense|Geplante Ausgabe|Dépense prévue|Spesa pianificata|Gasto previsto|Shpenzim i planifikuar
Zaplanowany wpływ|Planned income|Geplante Einnahme|Revenu prévu|Entrata pianificata|Ingreso previsto|E ardhur e planifikuar
Zaplanuj wydatek|Plan an expense|Ausgabe planen|Planifier une dépense|Pianifica una spesa|Planificar un gasto|Planifiko një shpenzim
Zaplanuj wpływ|Plan income|Einnahme planen|Planifier un revenu|Pianifica un’entrata|Planificar un ingreso|Planifiko një të ardhur
Nazwa tematu|Topic name|Themenname|Nom du sujet|Nome dell’argomento|Nombre del tema|Emri i temës
Podaj przynajmniej dwa znaki.|Enter at least two characters.|Gib mindestens zwei Zeichen ein.|Saisissez au moins deux caractères.|Inserisci almeno due caratteri.|Introduce al menos dos caracteres.|Shkruaj të paktën dy karaktere.
Uzupełnij plan|Complete the plan|Plan vervollständigen|Complétez le plan|Completa il piano|Completa el plan|Plotëso planin
Kategoria i kwota są potrzebne.|Enter a category and an amount.|Gib eine Kategorie und einen Betrag ein.|Indiquez une catégorie et un montant.|Inserisci una categoria e un importo.|Indica una categoría y un importe.|Vendos kategorinë dhe shumën.
Pusto. Napisz coś albo zaplanuj kwotę, zanim ktoś zdąży wydać.|Write a message or plan an expense or income.|Schreib eine Nachricht oder plane eine Ausgabe oder Einnahme.|Écrivez un message ou planifiez une dépense ou un revenu.|Scrivi un messaggio o pianifica una spesa o un’entrata.|Escribe un mensaje o planifica un gasto o ingreso.|Shkruaj një mesazh ose planifiko një shpenzim apo të ardhur.
Wrzuć do budżetu i na czat|Add to budget and chat|Zu Budget und Chat hinzufügen|Ajouter au budget et à la discussion|Aggiungi al budget e alla chat|Añadir al presupuesto y al chat|Shto në buxhet dhe në bisedë
Kto: {name}|Who: {name}|Wer: {name}|Qui : {name}|Chi: {name}|Quién: {name}|Kush: {name}
Wyślij wiadomość|Send message|Nachricht senden|Envoyer le message|Invia messaggio|Enviar mensaje|Dërgo mesazh
Cała rodzina|Whole family|Ganze Familie|Toute la famille|Tutta la famiglia|Toda la familia|E gjithë familja
Członek rodziny|Family member|Familienmitglied|Membre de la famille|Familiare|Familiar|Anëtar i familjes
Pracownik|Employee|Mitarbeiter|Employé|Dipendente|Empleado|Punonjës
Dodatkowo odłożone|Extra savings|Zusätzlich gespart|Épargne supplémentaire|Risparmi aggiuntivi|Ahorro adicional|Kursime shtesë
Niewykorzystany limit trafia do celów według priorytetu i kolejności dodania.|Unused budget goes to goals by priority and order added.|Ungenutztes Budget fließt nach Priorität und Erstellungsreihenfolge in die Ziele.|Le budget inutilisé est réparti entre les objectifs par priorité et ordre d’ajout.|Il budget inutilizzato va agli obiettivi per priorità e ordine di aggiunta.|El presupuesto sin usar se reparte entre los objetivos por prioridad y orden de creación.|Buxheti i papërdorur u ndahet synimeve sipas përparësisë dhe radhës së shtimit.
Nie dodano jeszcze celów — np. wakacje albo poduszka bezpieczeństwa. Niewykorzystany dzienny limit dzielimy według priorytetu i kolejności dodania.|Add a goal, such as a holiday or an emergency fund. Unused daily budget is allocated by priority and order added.|Füge ein Ziel hinzu, etwa einen Urlaub oder einen Notgroschen. Ungenutztes Tagesbudget wird nach Priorität und Erstellungsreihenfolge verteilt.|Ajoutez un objectif, par exemple des vacances ou une épargne de précaution. Le budget quotidien inutilisé est réparti par priorité et ordre d’ajout.|Aggiungi un obiettivo, come una vacanza o un fondo di emergenza. Il budget giornaliero inutilizzato è ripartito per priorità e ordine di aggiunta.|Añade un objetivo, como unas vacaciones o un fondo de emergencia. El presupuesto diario sin usar se reparte por prioridad y orden de creación.|Shto një synim, si pushimet ose një fond emergjence. Buxheti ditor i papërdorur ndahet sipas përparësisë dhe radhës së shtimit.
Termin (opcjonalnie)|Deadline (optional)|Termin (optional)|Échéance (facultative)|Scadenza (facoltativa)|Fecha límite (opcional)|Afati (opsional)
Termin: {date}|Deadline: {date}|Termin: {date}|Échéance : {date}|Scadenza: {date}|Fecha límite: {date}|Afati: {date}
Usunąć cel?|Delete goal?|Ziel löschen?|Supprimer l’objectif ?|Eliminare l’obiettivo?|¿Eliminar el objetivo?|Ta fshij synimin?
Usuń cel: {name}|Delete goal: {name}|Ziel löschen: {name}|Supprimer l’objectif : {name}|Elimina obiettivo: {name}|Eliminar objetivo: {name}|Fshi synimin: {name}
Zobacz plan celu: {name}|View goal plan: {name}|Zielplan ansehen: {name}|Voir le plan de l’objectif : {name}|Visualizza il piano: {name}|Ver el plan del objetivo: {name}|Shiko planin e synimit: {name}
{saved} z {target}|{saved} of {target}|{saved} von {target}|{saved} sur {target}|{saved} di {target}|{saved} de {target}|{saved} nga {target}
do {date}|by {date}|bis {date}|d’ici le {date}|entro il {date}|para el {date}|deri më {date}
w tym {amount} z dziennych limitów|including {amount} in unused daily budget|davon {amount} aus ungenutztem Tagesbudget|dont {amount} de budget quotidien inutilisé|di cui {amount} dal budget giornaliero inutilizzato|incluye {amount} del presupuesto diario sin usar|përfshirë {amount} nga buxheti ditor i papërdorur
np. Wakacje, nowy laptop|e.g. Holiday, new laptop|z. B. Urlaub, neuer Laptop|p. ex. vacances, nouvel ordinateur|es. vacanza, nuovo portatile|p. ej. vacaciones, portátil nuevo|p.sh. pushime, laptop i ri
Wyższy priorytet otrzymuje nadwyżki jako pierwszy. Przy remisie decyduje kolejność dodania. Zmiana przeliczy podział szacowanych oszczędności.|Surplus goes to higher-priority goals first. For equal priorities, earlier goals come first. Changing priority recalculates how estimated savings are allocated.|Überschüsse gehen zuerst an Ziele mit höherer Priorität. Bei Gleichstand zählt die Erstellungsreihenfolge. Eine Änderung berechnet die Verteilung der geschätzten Ersparnisse neu.|Le surplus va d’abord aux objectifs prioritaires. À priorité égale, l’ordre d’ajout compte. Toute modification recalcule la répartition de l’épargne estimée.|L’avanzo va prima agli obiettivi con priorità più alta. A parità conta l’ordine di aggiunta. La modifica ricalcola la ripartizione dei risparmi stimati.|El excedente va primero a los objetivos de mayor prioridad. Si tienen la misma prioridad, cuenta el orden de creación. El cambio recalcula el reparto del ahorro estimado.|Teprica u shkon fillimisht synimeve me përparësi më të lartë. Kur përparësia është e njëjtë, vendos radha e shtimit. Ndryshimi rillogarit ndarjen e kursimeve të vlerësuara.
Założenia obliczeń|Calculation assumptions|Berechnungsannahmen|Hypothèses de calcul|Ipotesi di calcolo|Supuestos del cálculo|Supozimet e llogaritjes
Brak prognozy|No forecast|Keine Prognose|Aucune prévision|Nessuna previsione|Sin previsión|Nuk ka parashikim
Plan celu|Goal plan|Zielplan|Plan de l’objectif|Piano dell’obiettivo|Plan del objetivo|Plani i synimit
Ten cel jest niedostępny lub został usunięty.|This goal is unavailable or was deleted.|Dieses Ziel ist nicht verfügbar oder wurde gelöscht.|Cet objectif est indisponible ou a été supprimé.|Questo obiettivo non è disponibile o è stato eliminato.|Este objetivo no está disponible o se eliminó.|Ky synim nuk është i disponueshëm ose është fshirë.
Miesięcznie|Monthly|Monatlich|Par mois|Al mese|Al mes|Në muaj
Tygodniowo|Weekly|Wöchentlich|Par semaine|A settimana|A la semana|Në javë
Dziennie|Daily|Täglich|Par jour|Al giorno|Al día|Në ditë
/ tydz.|/ wk.|/ Wo.|/ sem.|/ sett.|/ sem.|/ javë
Szacowany postęp celu|Estimated goal progress|Geschätzter Zielfortschritt|Progression estimée de l’objectif|Avanzamento stimato dell’obiettivo|Progreso estimado del objetivo|Ecuria e vlerësuar e synimit
Postęp obejmuje szacunek z niewykorzystanych limitów.|Progress includes estimated savings from unused budget.|Der Fortschritt umfasst geschätzte Ersparnisse aus ungenutztem Budget.|La progression inclut l’épargne estimée issue du budget inutilisé.|L’avanzamento include i risparmi stimati dal budget inutilizzato.|El progreso incluye el ahorro estimado del presupuesto sin usar.|Ecuria përfshin kursimet e vlerësuara nga buxheti i papërdorur.
Priorytet: {priority}.|Priority: {priority}.|Priorität: {priority}.|Priorité : {priority}.|Priorità: {priority}.|Prioridad: {priority}.|Përparësia: {priority}.
Przed tym celem: {count} · pozostało do sfinansowania {amount}. Prognoza uwzględnia tę kolejkę.|Goals ahead: {count} · {amount} still needed. The forecast accounts for this queue.|Ziele davor: {count} · noch {amount} benötigt. Die Prognose berücksichtigt diese Reihenfolge.|Objectifs prioritaires : {count} · reste à financer : {amount}. La prévision tient compte de cet ordre.|Obiettivi in precedenza: {count} · da finanziare: {amount}. La previsione tiene conto dell’ordine.|Objetivos por delante: {count} · quedan {amount} por financiar. La previsión tiene en cuenta esta cola.|Synime përpara: {count} · duhen ende {amount}. Parashikimi e merr parasysh këtë radhë.
Ten cel nie czeka na sfinansowanie innych celów.|No other goals are ahead of this one.|Vor diesem Ziel stehen keine anderen Ziele.|Aucun autre objectif ne passe avant celui-ci.|Nessun altro obiettivo precede questo.|Ningún otro objetivo va por delante de este.|Asnjë synim tjetër nuk është përpara këtij.
Według zapisanego postępu cel jest osiągnięty.|Based on recorded progress, you’ve reached this goal.|Laut gespeichertem Fortschritt hast du dieses Ziel erreicht.|D’après la progression enregistrée, l’objectif est atteint.|In base ai progressi registrati, hai raggiunto l’obiettivo.|Según el progreso registrado, has alcanzado el objetivo.|Sipas ecurisë së regjistruar, e ke arritur synimin.
Termin celu minął. Ustaw nową datę, aby przeliczyć plan.|The deadline has passed. Set a new date to recalculate the plan.|Der Termin ist verstrichen. Lege ein neues Datum fest, um den Plan neu zu berechnen.|L’échéance est passée. Fixez une nouvelle date pour recalculer le plan.|La scadenza è passata. Imposta una nuova data per ricalcolare il piano.|La fecha límite ya pasó. Fija una nueva fecha para recalcular el plan.|Afati ka kaluar. Vendos një datë të re për të rillogaritur planin.
Odkładaj {amount} {cadence}, aby osiągnąć cel do {date}.|Save {amount} {cadence} to reach your goal by {date}.|Spare {amount} {cadence}, um dein Ziel bis {date} zu erreichen.|Épargnez {amount} {cadence} pour atteindre votre objectif d’ici le {date}.|Risparmia {amount} {cadence} per raggiungere l’obiettivo entro il {date}.|Ahorra {amount} {cadence} para alcanzar el objetivo el {date}.|Kurse {amount} {cadence} për ta arritur synimin deri më {date}.
Dodaj termin celu, aby wyliczyć wymaganą kwotę odkładania.|Add a deadline to calculate how much to save.|Lege einen Termin fest, um den nötigen Sparbetrag zu berechnen.|Ajoutez une échéance pour calculer le montant à épargner.|Aggiungi una scadenza per calcolare quanto risparmiare.|Añade una fecha límite para calcular cuánto debes ahorrar.|Shto një afat për të llogaritur sa duhet të kursesh.
Wybrany termin|Selected deadline|Gewählter Termin|Échéance choisie|Scadenza scelta|Fecha límite elegida|Afati i zgjedhur
Nie ustawiono|Not set|Nicht festgelegt|Non défini|Non impostata|Sin especificar|Pa vendosur
Pozostały czas|Time remaining|Verbleibende Zeit|Temps restant|Tempo rimanente|Tiempo restante|Koha e mbetur
Termin minął|Deadline passed|Termin verstrichen|Échéance passée|Scadenza superata|Fecha límite vencida|Afati ka kaluar
Dni: {count}|Days: {count}|Tage: {count}|Jours : {count}|Giorni: {count}|Días: {count}|Ditë: {count}
Wymagane dla kolejki|Needed for goals in queue|Für die Zielreihenfolge nötig|Montant requis pour les objectifs en attente|Necessario per gli obiettivi in coda|Necesario para los objetivos en cola|Shuma e nevojshme për synimet në radhë
Wymagane odkładanie|Required savings|Nötiger Sparbetrag|Épargne nécessaire|Risparmio necessario|Ahorro necesario|Kursimet e nevojshme
Tempo wspólnej puli|Shared savings rate|Gemeinsame Sparrate|Rythme d’épargne commune|Ritmo di risparmio comune|Ritmo de ahorro común|Ritmi i kursimeve të përbashkëta
Brak danych|No data|Keine Daten|Aucune donnée|Nessun dato|Sin datos|Nuk ka të dhëna
Cel osiągnięty według szacunku|Estimated goal reached|Ziel laut Schätzung erreicht|Objectif atteint selon l’estimation|Obiettivo raggiunto secondo la stima|Objetivo alcanzado según la estimación|Synimi i arritur sipas vlerësimit
Tempo wystarcza do terminu|On track to meet the deadline|Sparrate reicht für den Termin|Objectif en bonne voie|Ritmo sufficiente per la scadenza|En camino de cumplir el plazo|Ritmi mjafton për afatin
Plan wymaga nowego terminu|The plan needs a new deadline|Der Plan braucht einen neuen Termin|Le plan nécessite une nouvelle échéance|Il piano richiede una nuova scadenza|El plan necesita una nueva fecha límite|Plani kërkon një afat të ri
Potrzebujemy historii wydatków|Spending history needed|Ausgabenverlauf erforderlich|Historique des dépenses nécessaire|Serve uno storico delle spese|Se necesita un historial de gastos|Nevojitet historiku i shpenzimeve
Sprawdź plan oszczędzania|Review the savings plan|Sparplan überprüfen|Examiner le plan d’épargne|Rivedi il piano di risparmio|Revisa el plan de ahorro|Kontrollo planin e kursimit
Ustal termin swojego celu|Set a deadline for your goal|Lege einen Termin für dein Ziel fest|Fixez une échéance pour votre objectif|Fissa una scadenza per l’obiettivo|Fija una fecha límite para tu objetivo|Vendos një afat për synimin
Sprawdź rzeczywisty stan odłożonych pieniędzy.|Check how much you’ve actually saved.|Überprüfe, wie viel du tatsächlich gespart hast.|Vérifiez le montant réellement épargné.|Controlla quanto hai effettivamente risparmiato.|Comprueba cuánto has ahorrado realmente.|Kontrollo sa ke kursyer në të vërtetë.
Przy obecnym tempie przewidywany termin to {date}.|At this rate, the estimated date is {date}.|Bei diesem Tempo ist der voraussichtliche Termin {date}.|À ce rythme, la date estimée est le {date}.|A questo ritmo, la data stimata è il {date}.|A este ritmo, la fecha estimada es el {date}.|Me këtë ritëm, data e parashikuar është {date}.
Prognoza pojawi się, gdy zapisane wydatki pozwolą wyliczyć dodatnie tempo oszczędzania.|A forecast appears when recorded expenses show that you can save.|Eine Prognose erscheint, sobald die erfassten Ausgaben einen positiven Sparbetrag ergeben.|Une prévision apparaît lorsque les dépenses enregistrées permettent de calculer une épargne positive.|La previsione appare quando le spese registrate indicano che puoi risparmiare.|La previsión aparece cuando los gastos registrados muestran que puedes ahorrar.|Parashikimi shfaqet kur shpenzimet e regjistruara tregojnë se mund të kursesh.
Symulacja oszczędzania|Savings simulation|Sparsimulation|Simulation d’épargne|Simulazione di risparmio|Simulación de ahorro|Simulimi i kursimeve
Porady dla Twojego celu|Tips for your goal|Tipps für dein Ziel|Conseils pour votre objectif|Consigli per il tuo obiettivo|Consejos para tu objetivo|Këshilla për synimin tënd
Ręcznie odłożone|Manually saved|Manuell erfasst|Épargne saisie manuellement|Risparmio inserito a mano|Ahorro registrado manualmente|Kursime të regjistruara manualisht
Ustaw termin celu|Set goal deadline|Zieltermin festlegen|Fixer l’échéance de l’objectif|Imposta scadenza|Fijar fecha límite del objetivo|Vendos afatin e synimit
Usuń termin|Remove deadline|Termin entfernen|Supprimer l’échéance|Rimuovi scadenza|Eliminar fecha límite|Hiq afatin
Nie zapisano celu|Could not save the goal|Ziel konnte nicht gespeichert werden|Impossible d’enregistrer l’objectif|Impossibile salvare l’obiettivo|No se pudo guardar el objetivo|Synimi nuk u ruajt
Spróbuj ponownie.|Try again.|Versuche es erneut.|Réessayez.|Riprova.|Inténtalo de nuevo.|Provo përsëri.
Odłożone ręcznie: {saved}. Szacunek z limitów: {estimated}.|Manually saved: {saved}. Estimated from unused budget: {estimated}.|Manuell gespart: {saved}. Aus ungenutztem Budget geschätzt: {estimated}.|Épargne saisie : {saved}. Estimation issue du budget inutilisé : {estimated}.|Risparmio inserito a mano: {saved}. Stima dal budget inutilizzato: {estimated}.|Ahorro registrado: {saved}. Estimación del presupuesto sin usar: {estimated}.|Kursime të regjistruara: {saved}. Vlerësim nga buxheti i papërdorur: {estimated}.
To nie jest potwierdzony stan oszczędności. Szacowana nadwyżka jest dzielona raz, według priorytetu i kolejności dodania.|This is an estimate of savings. The estimated surplus is allocated once, by priority and order added.|Dies ist eine Schätzung der Ersparnisse. Der geschätzte Überschuss wird einmal nach Priorität und Erstellungsreihenfolge verteilt.|Il s’agit d’une estimation. Le surplus estimé est réparti une fois, par priorité et ordre d’ajout.|Si tratta di una stima dei risparmi. L’avanzo stimato viene ripartito una sola volta, per priorità e ordine di aggiunta.|Es una estimación del ahorro. El excedente estimado se reparte una sola vez, por prioridad y orden de creación.|Ky është një vlerësim i kursimeve. Teprica e vlerësuar ndahet një herë, sipas përparësisë dhe radhës së shtimit.
Tempo wynika z zapisów: {count} dni od {date}. Dni bez zapisów obniżają średnie wydatki.|The rate uses {count} days of records starting on {date}. Days without records lower average spending.|Die Sparrate basiert auf {count} Tagen ab {date}. Tage ohne Buchungen senken die durchschnittlichen Ausgaben.|Le rythme repose sur {count} jours de données depuis le {date}. Les jours sans opération réduisent la moyenne des dépenses.|Il ritmo si basa su {count} giorni di registrazioni dal {date}. I giorni senza registrazioni riducono la spesa media.|El ritmo se basa en {count} días de registros desde el {date}. Los días sin registros reducen el gasto medio.|Ritmi bazohet në regjistrimet e {count} ditëve nga {date}. Ditët pa regjistrime ulin mesataren e shpenzimeve.
Miesiąc w przeliczeniu oznacza 30 dni, tydzień 7 dni. Prognoza zakłada podobne wydatki i nie gwarantuje dostępności pieniędzy.|Calculations use 30 days per month and 7 per week. The forecast assumes similar spending and does not guarantee funds will be available.|Die Berechnung nutzt 30 Tage pro Monat und 7 pro Woche. Die Prognose setzt ähnliche Ausgaben voraus und garantiert keine verfügbaren Mittel.|Le calcul compte 30 jours par mois et 7 par semaine. La prévision suppose des dépenses similaires et ne garantit pas la disponibilité des fonds.|Il calcolo usa 30 giorni al mese e 7 alla settimana. La previsione ipotizza spese simili e non garantisce la disponibilità dei fondi.|El cálculo usa 30 días por mes y 7 por semana. La previsión supone gastos similares y no garantiza que haya fondos disponibles.|Llogaritja përdor 30 ditë në muaj dhe 7 në javë. Parashikimi supozon shpenzime të ngjashme dhe nuk garanton fonde në dispozicion.
Limit rodziny|Family limit|Familienlimit|Limite familiale|Limite familiare|Límite familiar|Kufiri familjar
Zmiana dziennego limitu|Change the daily limit|Tageslimit ändern|Modifier la limite quotidienne|Modifica del limite giornaliero|Cambio del límite diario|Ndryshimi i kufirit ditor
Obecny limit: {amount} / dzień.|Current limit: {amount} per day.|Aktuelles Limit: {amount} pro Tag.|Limite actuelle : {amount} par jour.|Limite attuale: {amount} al giorno.|Límite actual: {amount} al día.|Kufiri aktual: {amount} në ditë.
Średnie wydatki: {amount} / dzień.|Average spending: {amount} per day.|Durchschnittliche Ausgaben: {amount} pro Tag.|Dépense moyenne : {amount} par jour.|Spesa media: {amount} al giorno.|Gasto medio: {amount} al día.|Shpenzimi mesatar: {amount} në ditë.
Brak historii — poniżej pokazujemy wyłącznie wariant budżetu.|With no spending history, only the budget scenario is shown.|Ohne Ausgabenverlauf wird nur das Budgetszenario angezeigt.|Sans historique de dépenses, seul le scénario budgétaire est affiché.|Senza uno storico delle spese viene mostrato solo lo scenario di budget.|Sin historial de gastos solo se muestra el escenario del presupuesto.|Pa historik shpenzimesh, shfaqet vetëm skenari i buxhetit.
Aby odkładać wymaganą kwotę do terminu, na codzienne wydatki powinno zostawać najwyżej:|To save enough by the deadline, keep daily spending at or below:|Um bis zum Termin genug zu sparen, sollten die täglichen Ausgaben höchstens betragen:|Pour épargner assez d’ici l’échéance, limitez vos dépenses quotidiennes à :|Per risparmiare abbastanza entro la scadenza, limita le spese giornaliere a:|Para ahorrar lo suficiente a tiempo, limita el gasto diario a:|Për të kursyer mjaftueshëm deri në afat, mbaji shpenzimet ditore deri në:
Sprawdź wariant wydawania o 20% mniej niż dotychczas:|Explore spending 20% less than before:|Prüfe ein Szenario mit 20 % weniger Ausgaben als bisher:|Testez un scénario avec 20 % de dépenses en moins :|Prova uno scenario con il 20% di spese in meno:|Prueba a gastar un 20 % menos que hasta ahora:|Shqyrto skenarin me 20% më pak shpenzime:
Sam niższy limit nie wystarczy do terminu. Nawet przy zerowych wydatkach brakuje {amount} dziennie. Rozważ późniejszy termin, tańszy cel lub dodatkowe środki.|A lower limit alone won’t meet the deadline. Even with no spending, you’d still need {amount} a day. Consider a later deadline, a smaller goal or additional funds.|Ein niedrigeres Limit allein reicht nicht. Selbst ohne Ausgaben fehlen {amount} pro Tag. Erwäge einen späteren Termin, ein kleineres Ziel oder zusätzliche Mittel.|Une limite plus basse ne suffit pas. Même sans dépenses, il manque {amount} par jour. Envisagez une échéance plus tardive, un objectif moins coûteux ou des fonds supplémentaires.|Un limite più basso da solo non basta. Anche senza spese mancano {amount} al giorno. Valuta una scadenza più lontana, un obiettivo meno costoso o fondi aggiuntivi.|Un límite más bajo no basta. Incluso sin gastos faltarían {amount} al día. Considera ampliar el plazo, reducir el objetivo o añadir fondos.|Vetëm një kufi më i ulët nuk mjafton. Edhe pa shpenzime mungojnë {amount} në ditë. Shqyrto një afat më të vonë, një synim më të vogël ose fonde shtesë.
Sprawdź wspólny limit rodziny ({currency}/dzień)|Test a shared family limit ({currency}/day)|Gemeinsames Familienlimit testen ({currency}/Tag)|Tester une limite familiale commune ({currency}/jour)|Prova un limite familiare condiviso ({currency}/giorno)|Probar un límite familiar común ({currency}/día)|Provo një kufi të përbashkët familjar ({currency}/ditë)
Sprawdź inny limit ({currency}/dzień)|Test a different limit ({currency}/day)|Anderes Limit testen ({currency}/Tag)|Tester une autre limite ({currency}/jour)|Prova un altro limite ({currency}/giorno)|Probar otro límite ({currency}/día)|Provo një kufi tjetër ({currency}/ditë)
Przy takim limicie|With this limit|Mit diesem Limit|Avec cette limite|Con questo limite|Con este límite|Me këtë kufi
Możliwe odkładanie: {amount} dziennie.|Possible savings: {amount} per day.|Mögliche Ersparnis: {amount} pro Tag.|Épargne possible : {amount} par jour.|Risparmio possibile: {amount} al giorno.|Ahorro posible: {amount} al día.|Kursime të mundshme: {amount} në ditë.
Około {count} dni do celu.|Estimated days to goal: {count}.|Geschätzte Tage bis zum Ziel: {count}.|Nombre de jours estimé avant l’objectif : {count}.|Giorni stimati per l’obiettivo: {count}.|Días estimados para el objetivo: {count}.|Ditë të parashikuara deri te synimi: {count}.
Ten wariant nie daje nadwyżki.|This scenario leaves no surplus.|Dieses Szenario lässt keinen Überschuss.|Ce scénario ne dégage aucun surplus.|Questo scenario non produce un avanzo.|Este escenario no deja excedente.|Ky skenar nuk lë tepricë.
Ten wariant pozwala zdążyć do terminu przy przyjętych założeniach.|Under these assumptions, this scenario meets the deadline.|Unter diesen Annahmen reicht dieses Szenario bis zum Termin aus.|Selon ces hypothèses, ce scénario permet de respecter l’échéance.|Con queste ipotesi, lo scenario rispetta la scadenza.|Con estos supuestos, el escenario cumple el plazo.|Me këto supozime, ky skenar e përmbush afatin.
Ten wariant nie wystarczy do wybranego terminu.|This scenario falls short of the chosen deadline.|Dieses Szenario reicht für den gewählten Termin nicht aus.|Ce scénario ne suffit pas pour respecter l’échéance choisie.|Questo scenario non basta per la scadenza scelta.|Este escenario no permite cumplir la fecha límite elegida.|Ky skenar nuk mjafton për afatin e zgjedhur.
Wpisz poprawną kwotę limitu.|Enter a valid limit.|Gib ein gültiges Limit ein.|Saisissez une limite valide.|Inserisci un limite valido.|Introduce un límite válido.|Shkruaj një kufi të vlefshëm.
Założenia symulacji|Simulation assumptions|Annahmen der Simulation|Hypothèses de simulation|Ipotesi della simulazione|Supuestos de la simulación|Supozimet e simulimit
Symulacja zachowuje obecny postęp i dotychczasowy budżet jako punkt odniesienia. Zakłada rzeczywiste ograniczenie wydatków do nowego limitu. Samo wpisanie niższego limitu nie odkłada pieniędzy. Scenariusze kategorii w poradach liczymy osobno.|The simulation uses current progress and budget as its baseline. It assumes you actually cut spending to the new limit. Entering a lower limit alone does not save money. Category scenarios in Tips are calculated separately.|Die Simulation verwendet den aktuellen Fortschritt und das bisherige Budget als Grundlage. Sie setzt voraus, dass die Ausgaben tatsächlich auf das neue Limit sinken. Die Eingabe allein spart kein Geld. Kategorieszenarien in den Tipps werden separat berechnet.|La simulation part de votre progression et de votre budget actuels. Elle suppose que vous réduisez réellement les dépenses à la nouvelle limite. Saisir une limite plus basse ne suffit pas à épargner. Les scénarios par catégorie sont calculés séparément.|La simulazione parte dai progressi e dal budget attuali. Presuppone che tu riduca davvero le spese al nuovo limite. Inserire un limite più basso non fa risparmiare da solo. Gli scenari per categoria nei consigli si calcolano separatamente.|La simulación toma como referencia el progreso y el presupuesto actuales. Supone que reduces el gasto al nuevo límite. Introducir un límite más bajo no ahorra dinero por sí solo. Los escenarios por categoría se calculan por separado.|Simulimi merr si pikënisje ecurinë dhe buxhetin aktual. Supozon se shpenzimet ulen realisht deri te kufiri i ri. Vetëm vendosja e një kufiri më të ulët nuk kursen para. Skenarët sipas kategorisë llogariten veçmas.
Przejdź do limitów rodziny|Go to family limits|Zu den Familienlimits|Ouvrir les limites familiales|Vai ai limiti familiari|Ir a los límites familiares|Shko te kufijtë familjarë
Przejdź do zmiany limitu|Go to limit settings|Zur Limiteinstellung|Ouvrir les réglages de la limite|Vai alle impostazioni del limite|Ir a los ajustes del límite|Shko te cilësimet e kufirit
Według zapisanego postępu cel został osiągnięty. Symulacja nie jest potrzebna.|Recorded progress shows the goal has been reached. No simulation is needed.|Laut gespeichertem Fortschritt ist das Ziel erreicht. Eine Simulation ist nicht nötig.|La progression enregistrée indique que l’objectif est atteint. Une simulation est inutile.|In base ai progressi registrati, l’obiettivo è raggiunto. Non serve una simulazione.|Según el progreso registrado, el objetivo se ha alcanzado. No hace falta simularlo.|Ecuria e regjistruar tregon se synimi është arritur. Simulimi nuk nevojitet.
Gdzie ograniczyć wydatki|Where to cut spending|Wo du Ausgaben senken kannst|Où réduire les dépenses|Dove ridurre le spese|Dónde reducir los gastos|Ku të ulësh shpenzimet
Wybierz kategorie, w których możesz ograniczyć wydatki o 20%. To symulacja — nie zmienia Twoich limitów ani zapisanych operacji.|Select categories where you could cut spending by 20%. This simulation leaves your limits and transactions as they are.|Wähle Kategorien, in denen du 20 % weniger ausgeben könntest. Die Simulation lässt Limits und Buchungen unverändert.|Choisissez les catégories où vous pourriez dépenser 20 % de moins. La simulation conserve vos limites et vos opérations.|Scegli le categorie in cui potresti spendere il 20% in meno. La simulazione lascia invariati limiti e operazioni.|Elige categorías en las que podrías gastar un 20 % menos. La simulación mantiene tus límites y operaciones.|Zgjidh kategoritë ku mund të shpenzosh 20% më pak. Simulimi i lë kufijtë dhe transaksionet siç janë.
{category}, oszczędność {amount} dziennie|{category}, save {amount} per day|{category}, {amount} pro Tag sparen|{category}, économiser {amount} par jour|{category}, risparmia {amount} al giorno|{category}, ahorra {amount} al día|{category}, kurse {amount} në ditë
−20% z {amount}|−20% of {amount}|−20 % von {amount}|−20 % sur {amount}|−20% di {amount}|−20 % de {amount}|−20% nga {amount}
Brak wydatków w kategoriach do porównania. Sugestie pojawią się po zapisaniu codziennych zakupów.|There are no expenses to compare. Suggestions will appear once you record everyday purchases.|Keine Ausgaben zum Vergleich vorhanden. Vorschläge erscheinen, sobald du tägliche Einkäufe erfasst.|Aucune dépense à comparer. Des suggestions apparaîtront lorsque vous enregistrerez vos achats quotidiens.|Non ci sono spese da confrontare. I suggerimenti appariranno dopo aver registrato gli acquisti quotidiani.|No hay gastos para comparar. Las sugerencias aparecerán cuando registres tus compras cotidianas.|Nuk ka shpenzime për krahasim. Sugjerimet shfaqen kur regjistron blerjet e përditshme.
Wynik wybranych zmian|Result of selected changes|Ergebnis der gewählten Änderungen|Résultat des changements choisis|Risultato delle modifiche selezionate|Resultado de los cambios seleccionados|Rezultati i ndryshimeve të zgjedhura
Tempo: {amount} dziennie.|Rate: {amount} per day.|Sparrate: {amount} pro Tag.|Rythme : {amount} par jour.|Ritmo: {amount} al giorno.|Ritmo: {amount} al día.|Ritmi: {amount} në ditë.
Około {count} dni szybciej.|Estimated days saved: {count}.|Geschätzte Zeitersparnis in Tagen: {count}.|Nombre de jours gagnés estimé : {count}.|Giorni risparmiati stimati: {count}.|Días de adelanto estimados: {count}.|Ditë të kursyera sipas vlerësimit: {count}.
Jeśli ograniczenie wydatków nie wystarczy, rozważ późniejszy termin lub niższą kwotę celu. Wybrane warianty nie zmieniają automatycznie Twojego budżetu.|If spending cuts aren’t enough, consider moving the deadline or reducing the target. Your budget stays as it is when you test a scenario.|Wenn Ausgabenkürzungen nicht reichen, erwäge einen späteren Termin oder einen niedrigeren Zielbetrag. Testszenarien ändern dein Budget nicht.|Si réduire les dépenses ne suffit pas, envisagez une échéance plus tardive ou un montant cible plus bas. La simulation conserve votre budget.|Se le riduzioni non bastano, valuta di posticipare la scadenza o ridurre l’importo obiettivo. La simulazione lascia invariato il budget.|Si recortar gastos no basta, considera ampliar el plazo o reducir el objetivo. La simulación mantiene tu presupuesto.|Nëse ulja e shpenzimeve nuk mjafton, shqyrto një afat më të vonë ose një shumë më të ulët. Simulimi e lë buxhetin siç është.
Dodano cel|Goal added|Ziel hinzugefügt|Objectif ajouté|Obiettivo aggiunto|Objetivo añadido|Synimi u shtua
Znajdziesz go w profilu. Otwórz jego plan, aby sprawdzić możliwości oszczędzania.|Find it in your profile. Open its plan to explore savings options.|Du findest es im Profil. Öffne den Plan, um Sparmöglichkeiten zu prüfen.|Retrouvez-le dans votre profil. Ouvrez son plan pour explorer les options d’épargne.|Lo trovi nel profilo. Apri il piano per valutare le opzioni di risparmio.|Lo encontrarás en tu perfil. Abre su plan para explorar opciones de ahorro.|Do ta gjesh te profili. Hap planin për të parë mundësitë e kursimit.
Nie dodano celu|Could not add the goal|Ziel konnte nicht hinzugefügt werden|Impossible d’ajouter l’objectif|Impossibile aggiungere l’obiettivo|No se pudo añadir el objetivo|Synimi nuk u shtua
Wydatek przekracza Twój aktualny budżet|This expense exceeds your current budget|Diese Ausgabe übersteigt dein aktuelles Budget|Cette dépense dépasse votre budget actuel|Questa spesa supera il tuo budget attuale|Este gasto supera tu presupuesto actual|Ky shpenzim tejkalon buxhetin tënd aktual
Do realizacji wydatku w dniu {date} brakuje {amount}.|You’re {amount} short of covering this expense on {date}.|Für diese Ausgabe am {date} fehlen dir {amount}.|Il manque {amount} pour couvrir cette dépense le {date}.|Mancano {amount} per coprire questa spesa il {date}.|Faltan {amount} para cubrir este gasto el {date}.|Mungojnë {amount} për ta mbuluar këtë shpenzim më {date}.
Do realizacji wydatku dzisiaj brakuje {amount}.|You’re {amount} short of covering this expense today.|Für diese Ausgabe fehlen dir heute {amount}.|Il manque {amount} pour couvrir cette dépense aujourd’hui.|Mancano {amount} per coprire questa spesa oggi.|Faltan {amount} para cubrir este gasto hoy.|Mungojnë {amount} për ta mbuluar këtë shpenzim sot.
Pierwszy możliwy termin zakupu|Earliest possible purchase date|Frühestmöglicher Kauftermin|Première date d’achat possible|Prima data di acquisto possibile|Primera fecha de compra posible|Data më e afërt e mundshme e blerjes
Brak terminu bez niedoboru|No date without a shortfall|Kein Termin ohne Fehlbetrag|Aucune date sans déficit|Nessuna data senza ammanco|No hay fecha sin déficit|Nuk ka datë pa mungesë fondesh
Już dzisiaj|Today|Schon heute|Dès aujourd’hui|Già oggi|Hoy mismo|Që sot
Za 1 dzień|In 1 day|In 1 Tag|Dans 1 jour|Tra 1 giorno|En 1 día|Pas 1 dite
Za {count} dni|In {count} days|In {count} Tagen|Dans {count} jours|Tra {count} giorni|En {count} días|Pas {count} ditësh
Według prognozy zakup w tym dniu nie spowoduje niedoboru przez kolejne 12 miesięcy. To szacunek, nie gwarancja.|The forecast estimates that buying on this date will leave no shortfall for the next 12 months.|Laut Schätzung führt ein Kauf an diesem Datum in den folgenden 12 Monaten zu keinem Fehlbetrag.|La prévision estime qu’un achat à cette date ne créera pas de déficit au cours des 12 mois suivants.|La previsione stima che un acquisto in questa data non generi ammanchi nei 12 mesi successivi.|La previsión estima que comprar en esa fecha no causará un déficit en los próximos 12 meses.|Parashikimi vlerëson se blerja në këtë datë nuk do të krijojë mungesë fondesh gjatë 12 muajve në vijim.
Przy obecnym planie nie znajdujemy terminu zakupu bez późniejszych niedoborów w najbliższych 365 dniach.|With the current plan, no purchase date in the next 365 days avoids a later shortfall.|Beim aktuellen Plan gibt es in den nächsten 365 Tagen keinen Kauftermin ohne späteren Fehlbetrag.|Avec le plan actuel, aucune date d’achat dans les 365 prochains jours n’évite un déficit ultérieur.|Con il piano attuale, nessuna data di acquisto nei prossimi 365 giorni evita un ammanco successivo.|Con el plan actual, ninguna fecha de compra en los próximos 365 días evita un déficit posterior.|Me planin aktual, asnjë datë blerjeje në 365 ditët e ardhshme nuk shmang një mungesë të mëvonshme.
Chwilowo wystarczy, ale później zabraknie|The purchase is affordable now, with a later shortfall|Kauf jetzt möglich, später entsteht ein Fehlbetrag|Achat possible maintenant, déficit plus tard|Acquisto possibile ora, ammanco in seguito|Compra posible ahora, déficit más adelante|Blerja mbulohet tani, por fondet mungojnë më vonë
Saldo pokryje zakup {cashDate}, jednak od {riskDate} prognoza po zakupie pokazuje niedobór. Największy: {amount}. Może to wymagać ograniczenia wydatków lub zadłużenia.|Your balance covers the purchase on {cashDate}, but the forecast shows a shortfall from {riskDate}, peaking at {amount}. This may require spending cuts or borrowing.|Das Guthaben deckt den Kauf am {cashDate}. Ab {riskDate} erwartet die Prognose einen Fehlbetrag von bis zu {amount}. Ausgabenkürzungen oder ein Kredit könnten nötig sein.|Le solde couvre l’achat le {cashDate}, mais la prévision indique un déficit à partir du {riskDate}, jusqu’à {amount}. Une réduction des dépenses ou un emprunt peut être nécessaire.|Il saldo copre l’acquisto il {cashDate}, ma dal {riskDate} la previsione indica un ammanco fino a {amount}. Potrebbe essere necessario ridurre le spese o chiedere un prestito.|El saldo cubre la compra el {cashDate}, pero desde el {riskDate} se prevé un déficit de hasta {amount}. Quizá necesites reducir gastos o endeudarte.|Gjendja e mbulon blerjen më {cashDate}, por nga {riskDate} parashikohet mungesë fondesh deri në {amount}. Mund të duhet të ulësh shpenzimet ose të marrësh hua.
Co chcesz zrobić?|What would you like to do?|Was möchtest du tun?|Que souhaitez-vous faire ?|Che cosa vuoi fare?|¿Qué quieres hacer?|Çfarë dëshiron të bësh?
Zapisz jako cel|Save as a goal|Als Ziel speichern|Enregistrer comme objectif|Salva come obiettivo|Guardar como objetivo|Ruaj si synim
Zacznij odkładać na ten wydatek.|Start saving for this expense.|Fange an, für diese Ausgabe zu sparen.|Commencez à épargner pour cette dépense.|Inizia a risparmiare per questa spesa.|Empieza a ahorrar para este gasto.|Fillo të kursesh për këtë shpenzim.
Wybierz termin bez niedoboru|Choose a date without a shortfall|Termin ohne Fehlbetrag wählen|Choisir une date sans déficit|Scegli una data senza ammanco|Elegir una fecha sin déficit|Zgjidh një datë pa mungesë fondesh
Przesuń wydatek na proponowany dzień.|Move the expense to the suggested day.|Verschiebe die Ausgabe auf den vorgeschlagenen Tag.|Reportez la dépense à la date proposée.|Sposta la spesa alla data proposta.|Mueve el gasto a la fecha sugerida.|Zhvendose shpenzimin në datën e propozuar.
Wróć do edycji kwoty|Return to amount editing|Zur Betragsbearbeitung zurück|Revenir à la modification du montant|Torna alla modifica dell’importo|Volver a editar el importe|Kthehu te ndryshimi i shumës
Zmień kwotę wydatku.|Change the expense amount.|Ändere den Ausgabenbetrag.|Modifiez le montant de la dépense.|Modifica l’importo della spesa.|Cambia el importe del gasto.|Ndrysho shumën e shpenzimit.
Zapisz mimo niedoboru|Save despite the shortfall|Trotz Fehlbetrag speichern|Enregistrer malgré le déficit|Salva nonostante l’ammanco|Guardar pese al déficit|Ruaj pavarësisht mungesës së fondeve
Na wybrany dzień zabraknie {amount}. Zapisanie operacji nie zapewnia jej finansowania.|The selected day is short by {amount}. Saving the transaction does not fund it.|Am gewählten Tag fehlen {amount}. Durch das Speichern wird die Buchung nicht finanziert.|Il manque {amount} pour la date choisie. Enregistrer l’opération ne la finance pas.|Per la data scelta mancano {amount}. Salvare l’operazione non la finanzia.|En la fecha elegida faltarán {amount}. Guardar la operación no la financia.|Në datën e zgjedhur mungojnë {amount}. Ruajtja e transaksionit nuk e financon atë.
Dzisiejszy limit|Today’s limit|Heutiges Limit|Limite du jour|Limite di oggi|Límite de hoy|Kufiri i sotëm
Dzisiejszy limit rodziny|Today’s family limit|Heutiges Familienlimit|Limite familiale du jour|Limite familiare di oggi|Límite familiar de hoy|Kufiri i sotëm familjar
Dzisiejszy limit: {limit}. Wydano {amount}.|Today’s limit: {limit}. Spent: {amount}.|Heutiges Limit: {limit}. Ausgegeben: {amount}.|Limite du jour : {limit}. Dépensé : {amount}.|Limite di oggi: {limit}. Speso: {amount}.|Límite de hoy: {limit}. Gastado: {amount}.|Kufiri i sotëm: {limit}. Shpenzuar: {amount}.
Ponad limit|Over the limit|Über dem Limit|Au-dessus de la limite|Oltre il limite|Por encima del límite|Mbi kufi
Ponad limit:|Over the limit:|Über dem Limit:|Au-dessus de la limite :|Oltre il limite:|Por encima del límite:|Mbi kufi:
Wydatki dziś|Spent today|Heute ausgegeben|Dépenses du jour|Spese di oggi|Gasto de hoy|Shpenzimet e sotme
Z limitu zostaje|Remaining limit|Vom Limit übrig|Limite restante|Limite residuo|Límite restante|Kufiri i mbetur
Do końca miesiąca|To month end|Bis Monatsende|Jusqu’à la fin du mois|Fino a fine mese|Hasta fin de mes|Deri në fund të muajit
Do kolejnego wpływu|To next income|Bis zur nächsten Einnahme|Jusqu’au prochain revenu|Fino alla prossima entrata|Hasta el próximo ingreso|Deri te e ardhura e radhës
Prognozowany niedobór|Forecast shortfall|Prognostizierter Fehlbetrag|Déficit prévu|Ammanco previsto|Déficit previsto|Mungesë e parashikuar fondesh
Prognoza na koniec miesiąca|Month-end forecast|Prognose zum Monatsende|Prévision de fin de mois|Previsione di fine mese|Previsión a fin de mes|Parashikimi në fund të muajit
Prognoza do kolejnego wpływu|Forecast to next income|Prognose bis zur nächsten Einnahme|Prévision jusqu’au prochain revenu|Previsione fino alla prossima entrata|Previsión hasta el próximo ingreso|Parashikimi deri te e ardhura e radhës
Wpisz poprawny dzienny limit.|Enter a valid daily limit.|Gib ein gültiges Tageslimit ein.|Saisissez une limite quotidienne valide.|Inserisci un limite giornaliero valido.|Introduce un límite diario válido.|Shkruaj një kufi ditor të vlefshëm.
Przy tym limicie zabraknie środków.|This limit would leave a shortfall.|Dieses Limit würde zu einem Fehlbetrag führen.|Cette limite entraînerait un déficit.|Questo limite causerebbe un ammanco.|Este límite provocaría un déficit.|Ky kufi do të krijonte mungesë fondesh.
Szacowana nadwyżka po zaplanowanych wydatkach.|Estimated surplus after planned expenses.|Geschätzter Überschuss nach geplanten Ausgaben.|Surplus estimé après les dépenses prévues.|Avanzo stimato dopo le spese pianificate.|Excedente estimado tras los gastos previstos.|Teprica e vlerësuar pas shpenzimeve të planifikuara.
Po rezerwie na zobowiązania|After setting aside funds for obligations|Nach Rücklage für Verbindlichkeiten|Après provision pour les engagements|Dopo aver accantonato i fondi per gli impegni|Tras la reserva para obligaciones|Pas rezervës për detyrimet
Limit wyższy o {amount} / dzień|Limit is {amount} higher per day|Limit liegt {amount} pro Tag höher|Limite supérieure de {amount} par jour|Limite più alto di {amount} al giorno|Límite {amount} más alto al día|Kufiri është {amount} më i lartë në ditë
Twój limit mieści się w budżecie|Your limit fits your budget|Dein Limit passt ins Budget|Votre limite respecte le budget|Il tuo limite rientra nel budget|Tu límite encaja en el presupuesto|Kufiri yt është brenda buxhetit
{count} dni od dzisiaj|{count} days from today|{count} Tage ab heute|{count} jours à partir d’aujourd’hui|{count} giorni da oggi|{count} días desde hoy|{count} ditë nga sot
bez dnia wpływu|excluding the income date|ohne den Tag der Einnahme|hors jour du revenu|escluso il giorno dell’entrata|sin incluir el día del ingreso|pa përfshirë ditën e të ardhurës
Jak liczymy prognozę?|How do we calculate the forecast?|Wie berechnen wir die Prognose?|Comment calculons-nous la prévision ?|Come calcoliamo la previsione?|¿Cómo calculamos la previsión?|Si e llogarisim parashikimin?
Zobacz, co bierzemy pod uwagę.|See what goes into the estimate.|Sieh, was in die Schätzung einfließt.|Découvrez les éléments pris en compte.|Scopri cosa include la stima.|Consulta qué se tiene en cuenta.|Shiko çfarë marrim parasysh.
Stan konta ustawisz w Profilu|Set your balance in Profile|Lege deinen Kontostand unter „Profil“ fest|Définissez votre solde dans Profil|Imposta il saldo nel Profilo|Configura el saldo en Perfil|Vendos gjendjen e llogarisë te Profili
Paragony: {count}|Receipts: {count}|Belege: {count}|Reçus : {count}|Ricevute: {count}|Recibos: {count}|Kuponë: {count}
Nie zapisano limitu|Could not save the limit|Limit konnte nicht gespeichert werden|Impossible d’enregistrer la limite|Impossibile salvare il limite|No se pudo guardar el límite|Kufiri nuk u ruajt
Zwiń limity rodziny|Hide family limits|Familienlimits ausblenden|Masquer les limites familiales|Nascondi i limiti familiari|Ocultar los límites familiares|Fshih kufijtë familjarë
Edytuj limity rodziny|Edit family limits|Familienlimits bearbeiten|Modifier les limites familiales|Modifica i limiti familiari|Editar los límites familiares|Ndrysho kufijtë familjarë
Pokaż limity rodziny|Show family limits|Familienlimits anzeigen|Afficher les limites familiales|Mostra i limiti familiari|Mostrar los límites familiares|Shfaq kufijtë familjarë
Sugerowany wspólny limit z planu celu: {amount} / dzień. Rozdziel zmianę między członków rodziny według własnego uznania.|Suggested shared limit from your goal plan: {amount} per day. Split the change among family members as you prefer.|Vorgeschlagenes gemeinsames Limit aus dem Zielplan: {amount} pro Tag. Verteile die Änderung nach Bedarf auf die Familienmitglieder.|Limite commune suggérée par le plan : {amount} par jour. Répartissez la modification entre les membres de la famille comme vous le souhaitez.|Limite condiviso suggerito dal piano: {amount} al giorno. Distribuisci la modifica tra i familiari come preferisci.|Límite común sugerido por el plan: {amount} al día. Reparte el cambio entre los familiares como prefieras.|Kufiri i përbashkët i sugjeruar nga plani: {amount} në ditë. Ndaje ndryshimin mes familjarëve sipas dëshirës.
Dodaj członków rodziny w profilu, aby ustawić ich limity.|Add family members in Profile to set their limits.|Füge im Profil Familienmitglieder hinzu, um ihre Limits festzulegen.|Ajoutez les membres de la famille dans Profil pour fixer leurs limites.|Aggiungi i familiari nel Profilo per impostare i loro limiti.|Añade familiares en Perfil para fijar sus límites.|Shto familjarët te Profili për të vendosur kufijtë e tyre.
Zmień limit: {name}|Change limit: {name}|Limit ändern: {name}|Modifier la limite : {name}|Modifica limite: {name}|Cambiar límite: {name}|Ndrysho kufirin: {name}
Dzienny limit: {name} ({currency})|Daily limit: {name} ({currency})|Tageslimit: {name} ({currency})|Limite quotidienne : {name} ({currency})|Limite giornaliero: {name} ({currency})|Límite diario: {name} ({currency})|Kufiri ditor: {name} ({currency})
Wspólny cel i prognoza uwzględniają wpisany limit. Zapisz, aby go zachować.|The shared goal and forecast reflect the entered limit. Save to keep it.|Das gemeinsame Ziel und die Prognose berücksichtigen das eingegebene Limit. Speichere es, um es zu übernehmen.|L’objectif commun et la prévision tiennent compte de la limite saisie. Enregistrez-la pour la conserver.|L’obiettivo comune e la previsione tengono conto del limite inserito. Salva per conservarlo.|El objetivo común y la previsión tienen en cuenta el límite introducido. Guárdalo para conservarlo.|Synimi i përbashkët dhe parashikimi marrin parasysh kufirin e vendosur. Ruaje për ta mbajtur.
Dzienny cel|Daily goal|Tagesziel|Objectif quotidien|Obiettivo giornaliero|Objetivo diario|Synimi ditor
Prognoza poniżej aktualizuje się podczas wpisywania.|The forecast below updates as you type.|Die Prognose unten aktualisiert sich während der Eingabe.|La prévision ci-dessous s’actualise pendant la saisie.|La previsione qui sotto si aggiorna mentre scrivi.|La previsión de abajo se actualiza mientras escribes.|Parashikimi më poshtë përditësohet ndërsa shkruan.
Ustaw stan portfela w profilu, aby zobaczyć prognozę.|Set your wallet balance in Profile to see the forecast.|Lege dein Guthaben im Profil fest, um die Prognose zu sehen.|Définissez le solde du portefeuille dans Profil pour voir la prévision.|Imposta il saldo del portafoglio nel Profilo per vedere la previsione.|Configura el saldo de la cartera en Perfil para ver la previsión.|Vendos gjendjen e portofolit te Profili për të parë parashikimin.
Dodaj stały wpływ z dniem miesiąca w profilu, aby zobaczyć prognozę do kolejnego wpływu.|Add recurring income with a day of the month in Profile to forecast until the next payment.|Füge im Profil regelmäßige Einnahmen mit einem Monatstag hinzu, um bis zur nächsten Zahlung zu planen.|Ajoutez un revenu récurrent avec un jour du mois dans Profil pour prévoir jusqu’au prochain versement.|Aggiungi un’entrata ricorrente con un giorno del mese nel Profilo per vedere la previsione fino al prossimo accredito.|Añade un ingreso recurrente con un día del mes en Perfil para ver la previsión hasta el siguiente ingreso.|Shto një të ardhur periodike me ditën e muajit te Profili për të parë parashikimin deri te pagesa e radhës.
Wykorzystanie miesięcznych limitów|Monthly budget used|Verbrauch des Monatslimits|Utilisation des limites mensuelles|Utilizzo dei limiti mensili|Uso de los límites mensuales|Përdorimi i kufijve mujorë
z {amount}|of {amount}|von {amount}|sur {amount}|di {amount}|de {amount}|nga {amount}
Codzienne wydatki względem limitu × liczba dni miesiąca. Bez stałych zobowiązań.|Daily spending compared with the daily limit multiplied by the days in the month. Recurring obligations are excluded.|Tägliche Ausgaben im Verhältnis zum Tageslimit mal Monatstage. Regelmäßige Verpflichtungen bleiben außen vor.|Dépenses quotidiennes comparées à la limite quotidienne multipliée par le nombre de jours du mois. Hors engagements récurrents.|Spese quotidiane rispetto al limite giornaliero moltiplicato per i giorni del mese. Impegni ricorrenti esclusi.|Gastos diarios frente al límite diario multiplicado por los días del mes. Excluye las obligaciones recurrentes.|Shpenzimet ditore krahasuar me kufirin ditor herë ditët e muajit. Detyrimet periodike përjashtohen.
Uwzględniamy wspólny portfel i operacje całej rodziny.|We include the shared wallet and all family transactions.|Gemeinsames Guthaben und alle Familienbuchungen fließen ein.|Le portefeuille commun et toutes les opérations de la famille sont pris en compte.|Sono inclusi il portafoglio condiviso e tutte le operazioni familiari.|Se incluyen la cartera común y todas las operaciones familiares.|Përfshihen portofoli i përbashkët dhe të gjitha transaksionet familjare.
Od dostępnych środków odejmujemy rezerwę na stałe oraz zapisane przyszłe wydatki, a potem wydatki według dziennego celu. Dzisiejsze wydatki pomniejszają pozostały cel na dzisiaj. Przyszłe wpływy nie zwiększają dostępnych środków. Prognoza zmienia się wraz z zapisami w portfelu.|From available funds we subtract a reserve for recurring and recorded future expenses, then projected spending at the daily limit. Today’s spending reduces what remains of today’s limit. Future income does not increase available funds. The forecast updates as the wallet changes.|Vom verfügbaren Guthaben ziehen wir eine Rücklage für regelmäßige und erfasste künftige Ausgaben sowie die prognostizierten Ausgaben gemäß Tageslimit ab. Heutige Ausgaben senken das Restlimit für heute. Künftige Einnahmen erhöhen das verfügbare Guthaben nicht. Die Prognose folgt den Buchungen.|Nous déduisons des fonds disponibles une provision pour les dépenses récurrentes et futures enregistrées, puis les dépenses selon la limite quotidienne. Les dépenses d’aujourd’hui réduisent le reste de la limite du jour. Les revenus futurs n’augmentent pas les fonds disponibles. La prévision évolue avec les opérations.|Dai fondi disponibili sottraiamo la riserva per spese ricorrenti e future registrate, poi le spese previste secondo il limite giornaliero. Le spese di oggi riducono il limite residuo di oggi. Le entrate future non aumentano i fondi disponibili. La previsione segue le operazioni del portafoglio.|Restamos de los fondos disponibles la reserva para gastos recurrentes y futuros registrados, además del gasto proyectado según el límite diario. Los gastos de hoy reducen el límite restante de hoy. Los ingresos futuros no aumentan los fondos disponibles. La previsión cambia con las operaciones de la cartera.|Nga fondet në dispozicion zbritet rezerva për shpenzimet periodike dhe të ardhshme të regjistruara, pastaj shpenzimet sipas kufirit ditor. Shpenzimet e sotme ulin kufirin e mbetur për sot. Të ardhurat e ardhshme nuk shtojnë fondet në dispozicion. Parashikimi ndryshon me regjistrimet e portofolit.
`.trim().split("\n");

const translations = new Map(rows.map(row => {
  const [source, ...values] = row.split("|");
  return [source, values] as const;
}));

type MessageValues = Record<string, string | number>;

export function translate(language: Language, source: string, values?: MessageValues): string {
  const message = translations.get(source)?.[languages.findIndex(([code]) => code === language) - 1] ?? source;
  return values
    ? message.replace(/\{(\w+)\}/g, (placeholder, key: string) => String(values[key] ?? placeholder))
    : message;
}

export function useTranslation() {
  const { language } = useLanguage();
  return useCallback((source: string, values?: MessageValues) => translate(language, source, values), [language]);
}
