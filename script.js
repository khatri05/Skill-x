/* ================================================
GLOBAL & ROOT SCRIPT
================================================
*/

// --- 1. FIREBASE CONFIGURATION ---

const firebaseConfig = {
  apiKey: "AIzaSyDz2AN2DT80rMNOP_uYI5lKaXIepmtlS50", // Note: This key is visible in the original files.
  authDomain: "skill-x-c5fd5.firebaseapp.com",
  projectId: "skill-x-c5fd5",
  storageBucket: "skill-x-c5fd5.appspot.com",
  messagingSenderId: "547683872219",
  appId: "1:547683872219:web:7b7f46273a4b5c23d38bfe",
  measurementId: "G-C6LFWGGR3R",
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
// const storage = firebase.storage(); // No longer needed for file uploads

// --- 2. GLOBAL STATE VARIABLES ---

let currentUser = null;
let currentUserId = null;
let currentJobId = null; // Used for opening job/apply modals
let currentUserRole = null; // <-- NEW: Reliable role storage
let userSkills = []; // For jobseeker profile
let allJobs = []; // For jobseeker job browsing
let allUsers = []; // For admin user management
let allAdminJobs = []; // For admin job management
let allFlags = []; // For admin flag management
let currentProfile = null; // Cache for current user's profile
let myConnections = []; // Cache for user's connection IDs
let notificationListeners = []; // To store listeners for cleanup
let recipientSearchCache = []; // Cache for message recipient search

// --- 3. GLOBAL HELPER FUNCTIONS ---

/**
 * Shows a specific content section and hides others.
 * @param {string} sectionId - The ID of the content section to show.
 */
function showSection(sectionId) {
  // Hide all content sections
  document.querySelectorAll(".content-section").forEach((section) => {
    section.classList.remove("active");
  });
  // Deactivate all menu items
  document.querySelectorAll(".sidebar-menu .menu-item").forEach((item) => {
    item.classList.remove("active");
  });

  // Show the target section
  const targetSection = document.getElementById(sectionId);
  if (targetSection) {
    targetSection.classList.add("active");
  }

  // Activate the corresponding menu item
  const targetMenuItem = document.querySelector(
    `.menu-item[onclick="showSection('${sectionId}')"]`
  );
  if (targetMenuItem) {
    targetMenuItem.classList.add("active");
  }
}

/**
 * Logs the user out, clears local storage, and redirects to index.
 */
async function logout() {
  try {
    // Detach all Firestore listeners
    notificationListeners.forEach((listener) => listener());
    notificationListeners = [];

    await auth.signOut();
    localStorage.clear();
    currentUser = null;
    currentUserId = null;
    currentUserRole = null; // <-- NEW: Clear role
    window.location.href = "index.html";
  } catch (error) {
    console.error("Error logging out:", error);
    // Removed alert
  }
}

/**
 * Toggles the password visibility in an input field.
 * @param {string} inputId - The ID of the password input.
 * @param {HTMLElement} icon - The eye icon element.
 */
function togglePassword(inputId, icon) {
  const input = document.getElementById(inputId);
  if (input.type === "password") {
    input.type = "text";
    icon.classList.remove("fa-eye");
    icon.classList.add("fa-eye-slash");
  } else {
    input.type = "password";
    icon.classList.remove("fa-eye-slash");
    icon.classList.add("fa-eye");
  }
}

/**
 * Displays an error message in a specified element.
 * @param {string} elementId - The ID of the error message container.
 * @param {string} message - The error message to display.
 */
function showError(elementId, message) {
  const errorElement = document.getElementById(elementId);
  if (errorElement) {
    errorElement.textContent = message;
    errorElement.style.display = "block";
    setTimeout(() => {
      errorElement.style.display = "none";
    }, 5000);
  }
}

/**
 * Displays a success message in a specified element.
 * @param {string} elementId - The ID of the success message container.
 * @param {string} message - The success message to display.
 */
function showSuccess(elementId, message) {
  const successElement = document.getElementById(elementId);
  if (successElement) {
    successElement.textContent = message;
    successElement.style.display = "block";
    setTimeout(() => {
      successElement.style.display = "none";
    }, 3000);
  }
}

/**
 * Generates initials from a name string.
 * @param {string} name - The full name.
 * @returns {string} The uppercase initials.
 */
function getInitials(name) {
  if (!name) return "U";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase();
}

/**
 * Formats a Firebase timestamp into a readable date.
 * @param {firebase.firestore.Timestamp} timestamp - The timestamp object.
 * @returns {string} A formatted date string (e.g., "MM/DD/YYYY").
 */
function formatDate(timestamp) {
  if (timestamp && typeof timestamp.toDate === "function") {
    return new Date(timestamp.toDate()).toLocaleDateString();
  }
  return "Recently";
}

/**
 * Toggles a profile form between read-only and editable states.
 * @param {'jobseeker' | 'recruiter'} role - The role of the user.
 * @param {boolean} isEditing - The desired edit state.
 */
function toggleProfileEdit(role, isEditing) {
  const formId =
    role === "jobseeker" ? "profileForm" : "companyProfileForm";
  const form = document.getElementById(formId);
  if (!form) return;

  const inputs = form.querySelectorAll("input, textarea, select");

  inputs.forEach((input) => {
    // Don't allow editing email
    if (
      input.id !== "email" &&
      input.id !== "companyEmail" &&
      input.type !== "file"
    ) {
      input.readOnly = !isEditing;
      input.disabled = !isEditing;
    }
  });

  // Toggle buttons
  document.getElementById("editProfileBtn").style.display = isEditing
    ? "none"
    : "inline-flex";
  document.getElementById("saveProfileBtn").style.display = isEditing
    ? "inline-flex"
    : "none";

  if (role === "jobseeker") {
    document.getElementById("skillInputArea").style.display = isEditing
      ? "flex"
      : "none";
    document.getElementById("resumeUploadArea").style.display = isEditing
      ? "block"
      : "none";
    document.getElementById("resumeView").style.display = isEditing
      ? "none"
      : "block";
    document.querySelectorAll(".skill-tag i").forEach((icon) => {
      icon.style.display = isEditing ? "inline" : "none";
    });
  }
}

/**
 * Switches between connection tabs (Find, Requests).
 * @param {string} tabName - The name of the tab to show ('find' or 'requests').
 */
function showConnectionTab(tabName) {
  document.querySelectorAll(".tab-content").forEach((content) => {
    content.classList.remove("active");
  });
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.remove("active");
  });

  document.getElementById(`connections-${tabName}-tab`).classList.add("active");
  document
    .querySelector(`.tab-btn[data-tab="${tabName}"]`)
    .classList.add("active");

  // Clear notification dot on tab if user clicks it
  if (tabName === "requests") {
    document.getElementById("requests-tab-dot").style.display = "none";
  }
}

// --- 4. INDEX PAGE (index.html) FUNCTIONS ---

function openLoginModal() {
  document.getElementById("loginModal").style.display = "block";
}
function closeLoginModal() {
  document.getElementById("loginModal").style.display = "none";
}
function openRegisterModal() {
  document.getElementById("registerModal").style.display = "block";
}
function closeRegisterModal() {
  document.getElementById("registerModal").style.display = "none";
}
function switchToRegister() {
  closeLoginModal();
  openRegisterModal();
}
function switchToLogin() {
  closeRegisterModal();
  openLoginModal();
}
function selectRole(role) {
  document.getElementById("roleSelection").style.display = "none";
  if (role === "jobseeker") {
    document.getElementById("jobseekerForm").style.display = "block";
  } else {
    document.getElementById("recruiterForm").style.display = "block";
  }
}
function backToRoleSelection() {
  document.getElementById("roleSelection").style.display = "block";
  document.getElementById("jobseekerForm").style.display = "none";
  document.getElementById("recruiterForm").style.display = "none";
}

/**
 * Handles the login form submission.
 */
async function handleLogin(event) {
  event.preventDefault();
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  document.getElementById("loginForm").style.display = "none";
  document.getElementById("loginLoading").style.display = "block";

  try {
    const userCredential = await auth.signInWithEmailAndPassword(
      email,
      password
    );
    // Auth listener will handle redirect
  } catch (error) {
    document.getElementById("loginForm").style.display = "block";
    document.getElementById("loginLoading").style.display = "none";
    let msg = "Login failed. Please check your credentials.";
    if (error.code === "auth/user-not-found")
      msg = "No account found with this email.";
    if (error.code === "auth/wrong-password") msg = "Incorrect password.";
    showError("loginError", msg);
  }
}

/**
 * Handles the jobseeker registration form.
 */
async function handleJobseekerRegister(event) {
  event.preventDefault();
  const fullName = document.getElementById("jsFullName").value.trim();
  const email = document.getElementById("jsEmail").value.trim();
  const phone = document.getElementById("jsPhone").value.trim();
  const password = document.getElementById("jsPassword").value;
  const title = document.getElementById("jsTitle").value.trim();
  const location = document.getElementById("jsLocation").value.trim();

  if (!fullName || !email || !phone || !password) {
    showError("registerError", "Please fill in all required fields.");
    return;
  }

  document.getElementById("jobseekerForm").style.display = "none";
  document.getElementById("registerLoading").style.display = "block";

  try {
    const userCredential = await auth.createUserWithEmailAndPassword(
      email,
      password
    );
    const userId = userCredential.user.uid;

    // Create user document
    await db.collection("users").doc(userId).set({
      userId: userId,
      email: email,
      role: "jobseeker",
      status: "active",
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

    // Create jobseeker profile document
    await db.collection("jobseekers").doc(userId).set({
      userId: userId,
      fullName: fullName,
      email: email,
      phone: phone,
      title: title || "",
      location: location || "",
      bio: "",
      experience: "",
      education: "",
      skills: [],
      resume: "",
      profilePicture: "",
      connections: [],
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

    showSuccess("registerSuccess", "Account created! Redirecting...");
    // Auth listener will handle redirect
  } catch (error) {
    document.getElementById("jobseekerForm").style.display = "block";
    document.getElementById("registerLoading").style.display = "none";
    let msg = "Registration failed. Please try again.";
    if (error.code === "auth/email-already-in-use")
      msg = "This email is already in use.";
    if (error.code === "auth/weak-password")
      msg = "Password must be at least 6 characters.";
    showError("registerError", msg);
  }
}

/**
 * Handles the recruiter registration form.
 */
async function handleRecruiterRegister(event) {
  event.preventDefault();
  const companyName = document.getElementById("recCompanyName").value.trim();
  const email = document.getElementById("recEmail").value.trim();
  const phone = document.getElementById("recPhone").value.trim();
  const password = document.getElementById("recPassword").value;
  const gst = document.getElementById("recGST").value.trim();
  const industry = document.getElementById("recIndustry").value.trim();
  const location = document.getElementById("recLocation").value.trim();

  if (!companyName || !email || !phone || !password) {
    showError("registerError", "Please fill in all required fields.");
    return;
  }

  document.getElementById("recruiterForm").style.display = "none";
  document.getElementById("registerLoading").style.display = "block";

  try {
    const userCredential = await auth.createUserWithEmailAndPassword(
      email,
      password
    );
    const userId = userCredential.user.uid;

    // Create user document
    await db.collection("users").doc(userId).set({
      userId: userId,
      email: email,
      role: "recruiter",
      status: "active",
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

    // Create recruiter profile document
    await db.collection("recruiters").doc(userId).set({
      userId: userId,
      companyName: companyName,
      email: email,
      phone: phone,
      location: location || "",
      industry: industry || "",
      companySize: "",
      website: "",
      gst: gst || "",
      description: "",
      logo: "",
      verified: false,
      verificationStatus: "pending", // Auto-request verification
      verificationRequestedAt: firebase.firestore.FieldValue.serverTimestamp(),
      connections: [],
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

    showSuccess(
      "registerSuccess",
      "Account created! Verification pending. Redirecting..."
    );
    // Auth listener will handle redirect
  } catch (error) {
    document.getElementById("recruiterForm").style.display = "block";
    document.getElementById("registerLoading").style.display = "none";
    let msg = "Registration failed. Please try again.";
    if (error.code === "auth/email-already-in-use")
      msg = "This email is already in use.";
    if (error.code === "auth/weak-password")
      msg = "Password must be at least 6 characters.";
    showError("registerError", msg);
  }
}

// --- 5. JOBSEEKER (jobseeker-dashboard.html) FUNCTIONS ---

/**
 * Loads the jobseeker's profile data into the form.
 */
async function loadUserProfile() {
  try {
    const profileDoc = await db.collection("jobseekers").doc(currentUserId).get();
    const appSnap = await db
      .collection("applications")
      .where("jobseekerId", "==", currentUserId)
      .get();

    if (!profileDoc.exists) {
      console.warn("Jobseeker profile does not exist. Please save.");
      toggleProfileEdit("jobseeker", true); // Force edit mode if no profile
      return;
    }
    const profile = profileDoc.data();
    currentProfile = profile; // Cache profile
    myConnections = profile.connections || []; // Cache connections

    // Top nav
    document.getElementById("userName").textContent = profile.fullName || "User";
    document.getElementById("userTitle").textContent =
      profile.title || "Job Seeker";
    if (profile.profilePicture) {
      document.getElementById("userAvatar").innerHTML =
        `<img src="${profile.profilePicture}" alt="Avatar">`;
    } else {
      document.getElementById("userAvatar").innerHTML =
        `<div class="user-avatar-initials">${getInitials(profile.fullName)}</div>`;
    }

    // New Profile Page Header
    document.getElementById("profileName").textContent = profile.fullName;
    document.getElementById("profileTitle").textContent =
      profile.title || "Job Seeker";
    document.getElementById("profileBio").textContent =
      profile.bio || "Tell us about yourself... (Edit profile to add bio)";
    document.getElementById("connectionsCount").textContent =
      myConnections.length; // This will be updated by loadMyConnections
    document.getElementById("applicationsCount").textContent = appSnap.size;

    if (profile.profilePicture) {
      document.getElementById("profileAvatarLarge").innerHTML =
        `<img src="${profile.profilePicture}" alt="Profile" class="profile-avatar-large">`;
    } else {
      document.getElementById("profileAvatarLarge").innerHTML =
        getInitials(profile.fullName);
    }

    // Profile Form
    document.getElementById("fullName").value = profile.fullName || "";
    document.getElementById("email").value = profile.email || "";
    document.getElementById("phone").value = profile.phone || "";
    document.getElementById("title").value = profile.title || "";
    document.getElementById("location").value = profile.location || "";
    document.getElementById("profilePictureUrl").value = profile.profilePicture || ""; // Load Pic URL
    document.getElementById("bio").value = profile.bio || "";
    document.getElementById("experience").value = profile.experience || "";
    document.getElementById("education").value = profile.education || "";

    // Skills
    userSkills = profile.skills || [];
    renderSkills();

    // Resume
    const resumeView = document.getElementById("resumeView");
    document.getElementById("resumeFile").value = profile.resume || ""; // Load Resume URL
    if (profile.resume) {
      resumeView.innerHTML = `<p>
        <i class="fas fa-file-pdf"></i> 
        <a href="${profile.resume}" target="_blank">View Current Resume</a>
      </p>`;
    } else {
      resumeView.innerHTML =
        "<p>You have not added a resume link. Please edit your profile to add one.</p>";
    }

    // Set initial state to read-only
    toggleProfileEdit("jobseeker", false);
  } catch (error) {
    console.error("Error loading profile:", error);
  }
}

/**
 * Saves the jobseeker's profile data.
 */
async function saveProfile() {
  const saveBtn = document.getElementById("saveProfileBtn");
  saveBtn.disabled = true;
  saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';

  try {
    const profileData = {
      fullName: document.getElementById("fullName").value.trim(),
      phone: document.getElementById("phone").value.trim(),
      title: document.getElementById("title").value.trim(),
      location: document.getElementById("location").value.trim(),
      bio: document.getElementById("bio").value.trim(),
      experience: document.getElementById("experience").value.trim(),
      education: document.getElementById("education").value.trim(),
      skills: userSkills, // userSkills is updated by addSkill/removeSkill
      
      // --- UPDATED --- Save from URL fields
      profilePicture: document.getElementById("profilePictureUrl").value.trim(),
      resume: document.getElementById("resumeFile").value.trim(),
    };

    // Save all data to Firestore
    await db
      .collection("jobseekers")
      .doc(currentUserId)
      .set(profileData, { merge: true });

    // Removed alert
    loadUserProfile(); // Reload to show new data and reset state
  } catch (error) {
    console.error("Error saving profile:", error);
    // Removed alert
  } finally {
    saveBtn.disabled = false;
    saveBtn.innerHTML = '<i class="fas fa-save"></i> Save Changes';
  }
}

function addSkill() {
  const skillInput = document.getElementById("skillInput");
  const skill = skillInput.value.trim();
  if (skill && !userSkills.includes(skill)) {
    userSkills.push(skill);
    renderSkills();
    skillInput.value = "";
  }
}
function removeSkill(skillToRemove) {
  userSkills = userSkills.filter((skill) => skill !== skillToRemove);
  renderSkills();
}
function renderSkills() {
  const container = document.getElementById("skillsContainer");
  const isEditing =
    document.getElementById("saveProfileBtn").style.display === "inline-flex";
  container.innerHTML = userSkills
    .map(
      (skill) => `
        <div class="skill-tag">
            ${skill}
            <i class="fas fa-times" onclick="removeSkill('${skill}')" style="display: ${
        isEditing ? "inline" : "none"
      }"></i>
        </div>
    `
    )
    .join("");
}

/**
 * Loads active jobs for the jobseeker.
 */
async function loadJobseekerJobs() {
  const grid = document.getElementById("jobsGrid");
  grid.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading jobs...</p></div>`;
  try {
    const jobsSnapshot = await db
      .collection("jobs")
      .where("status", "==", "active")
      .get();

    let jobs = jobsSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    jobs.sort(
      (a, b) =>
        (b.postedDate?.toMillis() || 0) - (a.postedDate?.toMillis() || 0)
    );
    allJobs = jobs; // Cache for filtering
    renderJobseekerJobs(allJobs);
  } catch (error) {
    console.error("Error loading jobs:", error);
    grid.innerHTML = `<div class="empty-state">
      <i class="fas fa-exclamation-circle"></i><h3>Error Loading Jobs</h3>
      <p>Please try again later.</p>
    </div>`;
  }
}

/**
 * Renders job cards for the jobseeker.
 * @param {Array} jobs - An array of job objects.
 */
function renderJobseekerJobs(jobs) {
  const jobsGrid = document.getElementById("jobsGrid");
  if (jobs.length === 0) {
    jobsGrid.innerHTML = `<div class="empty-state">
        <i class="fas fa-briefcase"></i><h3>No Jobs Found</h3>
        <p>Try adjusting your filters or check back later.</p>
      </div>`;
    return;
  }

  jobsGrid.innerHTML = jobs
    .map((job) => {
      const companyInitial = getInitials(job.companyName);
      return `
        <div class="job-card" onclick="openJobDetail('${job.id}')">
            <div class="job-card-header">
                <div class="company-logo">${companyInitial}</div>
                <div class="job-info">
                    <h3>${job.title}</h3>
                    <p>${job.companyName}</p>
                </div>
            </div>
            <div class="job-details">
                <div class="job-detail-item"><i class="fas fa-map-marker-alt"></i> ${
                  job.location
                }</div>
                <div class="job-detail-item"><i class="fas fa-briefcase"></i> ${
                  job.jobType
                }</div>
                <div class="job-detail-item"><i class="fas fa-clock"></i> ${
                  job.experience || "N/A"
                }</div>
            </div>
            <div class="job-description">${job.description.substring(
              0,
              100
            )}...</div>
            <div class="job-card-footer">
                <span class="job-posted">Posted: ${formatDate(
                  job.postedDate
                )}</span>
                <button class="btn btn-primary btn-sm" onclick="event.stopPropagation(); openApplyModal('${
                  job.id
                }')">Apply Now</button>
            </div>
        </div>
      `;
    })
    .join("");
}

function filterJobseekerJobs() {
  const jobType = document.getElementById("jobTypeFilter").value;
  const location = document.getElementById("locationFilter").value.toLowerCase();
  const experience = document.getElementById("experienceFilter").value;

  let filteredJobs = allJobs;
  if (jobType) {
    filteredJobs = filteredJobs.filter((job) => job.jobType === jobType);
  }
  if (location) {
    filteredJobs = filteredJobs.filter((job) =>
      job.location.toLowerCase().includes(location)
    );
  }
  if (experience) {
    filteredJobs = filteredJobs.filter(
      (job) => (job.experience || "").includes(experience)
    );
  }
  renderJobseekerJobs(filteredJobs);
}

function resetFilters() {
  document.getElementById("jobTypeFilter").value = "";
  document.getElementById("locationFilter").value = "";
  document.getElementById("experienceFilter").value = "";
  renderJobseekerJobs(allJobs);
}

/**
 * Opens the job detail modal.
 * @param {string} jobId - The ID of the job to display.
 */
async function openJobDetail(jobId) {
  currentJobId = jobId;
  const job = allJobs.find((j) => j.id === jobId);
  if (!job) return;

  document.getElementById("modalJobTitle").textContent = job.title;
  document.getElementById("jobDetailBody").innerHTML = `
    <div style="margin-bottom: 20px;">
        <h3 style="color: var(--primary-color); margin-bottom: 10px;">${
          job.companyName
        }</h3>
        <div class="job-details" style="margin-bottom: 20px;">
            <div class="job-detail-item"><i class="fas fa-map-marker-alt"></i> ${
              job.location
            }</div>
            <div class="job-detail-item"><i class="fas fa-briefcase"></i> ${
              job.jobType
            }</div>
            <div class="job-detail-item"><i class="fas fa-clock"></i> ${
              job.experience || "N/A"
            }</div>
            ${
              job.salary
                ? `<div class="job-detail-item"><i class="fas fa-dollar-sign"></i> ${job.salary}</div>`
                : ""
            }
            <div class="job-detail-item"><i class="fas fa-calendar"></i> Posted: ${formatDate(
              job.postedDate
            )}</div>
        </div>
    </div>
    <div style="margin-bottom: 25px;">
        <h4 style="margin-bottom: 10px;">Job Description</h4>
        <p style="line-height: 1.8;">${job.description.replace(
          /\n/g,
          "<br>"
        )}</p>
    </div>
    ${
      job.requirements && job.requirements.length > 0
        ? `
        <div style="margin-bottom: 25px;">
            <h4 style="margin-bottom: 10px;">Requirements</h4>
            <ul style="margin-left: 20px; line-height: 2;">
                ${job.requirements.map((req) => `<li>${req}</li>`).join("")}
            </ul>
        </div>
    `
        : ""
    }
    <div style="text-align: center; padding-top: 20px; border-top: 1px solid var(--border-color);">
        <button class="btn btn-primary" onclick="openApplyModal('${
          job.id
        }')">Apply for this Position</button>
    </div>
  `;
  document.getElementById("jobDetailModal").style.display = "block";
}

/**
 * Opens the application modal, first checking for a resume.
 * @param {string} jobId - The ID of the job to apply for.
 */
async function openApplyModal(jobId) {
  try {
    const profileDoc = await db.collection("jobseekers").doc(currentUserId).get();
    const resumeUrl = profileDoc.data()?.resume;

    currentJobId = jobId;
    document.getElementById("jobDetailModal").style.display = "none";
    document.getElementById("applyJobForm").reset();
    
    const applyError = document.getElementById("applyError");
    const applyForm = document.getElementById("applyJobForm");

    if (!resumeUrl) {
      // Show error inside the modal and hide the form
      showError("applyError", "You must add a resume link to your profile before applying. Please go to your profile and add one.");
      applyForm.style.display = 'none';
    } else {
      // Show the form and resume link
      applyError.style.display = 'none';
      applyForm.style.display = 'block';
      document.getElementById("resumeHelpText").innerHTML = `Your profile resume link will be sent. <a href="${resumeUrl}" target="_blank">View Resume</a>`;
    }

    document.getElementById("applyJobModal").style.display = "block";
  } catch (error) {
    console.error("Error checking for resume:", error);
    showError("applyError", "Could not verify your profile. Please try again.");
    document.getElementById("applyJobModal").style.display = "block";
  }
}


function closeApplyModal() {
  document.getElementById("applyJobModal").style.display = "none";
}
function closeJobModal() {
  document.getElementById("jobDetailModal").style.display = "none";
}

/**
 * Submits a job application.
 */
async function submitApplication(event) {
  event.preventDefault();
  if (!currentJobId) return;

  const applyBtn = event.target.querySelector('button[type="submit"]');
  applyBtn.disabled = true;
  applyBtn.textContent = "Submitting...";

  let submissionSuccess = false; // <-- We'll use this to track success

  try {
    // Check for existing application
    const existingApp = await db
      .collection("applications")
      .where("jobId", "==", currentJobId)
      .where("jobseekerId", "==", currentUserId)
      .get();

    if (!existingApp.empty) {
      showError("applyError", "You have already applied for this job.");
      closeApplyModal();
      return;
    }

    const jobDoc = await db.collection("jobs").doc(currentJobId).get();
    const profileDoc = await db.collection("jobseekers").doc(currentUserId).get();

    if (!jobDoc.exists || !profileDoc.exists) {
      throw new Error("Job or profile data not found.");
    }
    const jobData = jobDoc.data();
    const profileData = profileDoc.data();

    if (!profileData.resume) {
      showError("applyError", "Error: No resume link found on profile. Please add one.");
      closeApplyModal();
      return;
    }

    // --- Database Writes ---
    await db.collection("applications").add({
      jobId: currentJobId,
      jobseekerId: currentUserId,
      recruiterId: jobData.recruiterId,
      status: "pending",
      coverLetter: document.getElementById("coverLetter").value.trim(),
      resume: profileData.resume, // Attach the resume URL from profile
      appliedDate: firebase.firestore.FieldValue.serverTimestamp(),
    });

    // Increment applicationsCount on the job
    await db
      .collection("jobs")
      .doc(currentJobId)
      .update({
        applicationsCount: firebase.firestore.FieldValue.increment(1),
      });
    
    // --- NEW: Send notification to recruiter ---
    await createNotification(
      jobData.recruiterId,
      `${profileData.fullName} applied for your job: ${jobData.title}`
    );

    // --- If we get here, it worked ---
    submissionSuccess = true; // <-- Mark as successful
    // Removed alert

  } catch (error) {
    console.error("Error submitting application:", error);
    showError("applyError", "Failed to submit application. Please try again."); // <-- Use modal error
    submissionSuccess = false; // <-- Mark as failed

  } finally {
    // --- This runs no matter what ---
    applyBtn.disabled = false;
    applyBtn.textContent = "Submit Application";
    
    if (submissionSuccess) {
      closeApplyModal();
      loadJobseekerApplications(); // Reload applications list on success
    }
  }
}


/**
 * Loads the jobseeker's past applications.
 */
async function loadJobseekerApplications() {
  const container = document.getElementById("applicationsContainer");
  container.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading applications...</p></div>`;
  try {
    const appSnapshot = await db
      .collection("applications")
      .where("jobseekerId", "==", currentUserId)
      .get();

    let applications = [];
    for (const doc of appSnapshot.docs) {
      const appData = doc.data();
      const jobDoc = await db.collection("jobs").doc(appData.jobId).get();
      if (jobDoc.exists) {
        applications.push({ id: doc.id, ...appData, job: jobDoc.data() });
      }
    }
    applications.sort(
      (a, b) =>
        (b.appliedDate?.toMillis() || 0) - (a.appliedDate?.toMillis() || 0)
    );

    if (applications.length === 0) {
      container.innerHTML = `<div class="empty-state">
          <i class="fas fa-file-alt"></i><h3>No Applications Yet</h3>
          <p>Start applying to jobs to track your progress here.</p>
        </div>`;
      return;
    }

    container.innerHTML = applications
      .map(
        (app) => `
        <div class="application-card">
            <div class="application-header">
                <div>
                    <h3>${app.job.title}</h3>
                    <p style="color: var(--light-text); margin: 5px 0;">${
                      app.job.companyName
                    }</p>
                    <p style="color: var(--light-text); font-size: 13px;">Applied: ${formatDate(
                      app.appliedDate
                    )}</p>
                </div>
                <span class="status-badge status-${
                  app.status
                }">${app.status.toUpperCase()}</span>
            </div>
            <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid var(--border-color);">
                <p style="font-weight: 500; margin-bottom: 8px;">Cover Letter:</p>
                <p style="color: var(--light-text); line-height: 1.6;">${app.coverLetter.substring(
                  0,
                  200
                )}...</p>
            </div>
        </div>
      `
      )
      .join("");
  } catch (error) {
    console.error("Error loading applications:", error);
    container.innerHTML = `<div class="empty-state">
      <i class="fas fa-exclamation-circle"></i><h3>Error Loading Applications</h3>
      <p>Please try again later.</p>
    </div>`;
  }
}

/**
 * Loads messages for the jobseeker.
 */
async function loadJobseekerMessages() {
  const messageList = document.getElementById("messageList");
  messageList.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading messages...</p></div>`;
  try {
    const messagesSnapshot = await db
      .collection("messages")
      .where("receiverId", "==", currentUserId)
      .get();

    let messages = [];
    for (const doc of messagesSnapshot.docs) {
      const msg = doc.data();
      const senderDoc = await db.collection("users").doc(msg.senderId).get();
      let senderName = "Unknown User";
      if (senderDoc.exists) {
        const senderRole = senderDoc.data().role;
        if (senderRole === "recruiter") {
          const recDoc = await db
            .collection("recruiters")
            .doc(msg.senderId)
            .get();
          senderName = recDoc.data()?.companyName || "Recruiter";
        } else if (senderRole === "admin") {
          senderName = "Skill-X Admin";
        } else {
          const jsDoc = await db
            .collection("jobseekers")
            .doc(msg.senderId)
            .get();
          senderName = jsDoc.data()?.fullName || "Job Seeker";
        }
      }
      messages.push({ id: doc.id, ...msg, senderName });
    }
    messages.sort(
      (a, b) =>
        (b.timestamp?.toMillis() || 0) - (a.timestamp?.toMillis() || 0)
    );

    if (messages.length === 0) {
      messageList.innerHTML = `<div class="empty-state">
          <i class="fas fa-envelope"></i><h3>No Messages</h3>
          <p>You have no messages in your inbox.</p>
        </div>`;
      return;
    }

    messageList.innerHTML = messages
      .map(
        (msg) => `
        <div class="message-card ${
          !msg.read ? "unread" : ""
        }" onclick="openMessage('${msg.id}')">
            <div class="message-header">
                <span class="message-sender">${msg.senderName}</span>
                <span class="message-time">${formatDate(msg.timestamp)}</span>
            </div>
            <div class="message-subject">${msg.subject}</div>
            <div class="message-preview">${msg.message.substring(0, 100)}...</div>
        </div>
      `
      )
      .join("");
  } catch (error) {
    console.error("Error loading messages:", error);
    messageList.innerHTML = `<div class="empty-state">
      <i class="fas fa-exclamation-circle"></i><h3>Error Loading Messages</h3>
      <p>Please try again later.</p>
    </div>`;
  }
}

/**
 * Loads pending connection requests for the jobseeker.
 */
async function loadJobseekerConnectionRequests() {
  const container = document.getElementById("connectionRequestsContainer");
  container.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading requests...</p></div>`;
  try {
    const reqSnapshot = await db
      .collection("connectionRequests")
      .where("receiverId", "==", currentUserId)
      .where("status", "==", "pending")
      .get();

    if (reqSnapshot.empty) {
      container.innerHTML = `<div class="empty-state" style="padding: 20px;">
        <i class="fas fa-user-plus" style="font-size: 40px;"></i>
        <h3 style="font-size: 18px;">No Pending Requests</h3>
      </div>`;
      return;
    }

    let requests = [];
    for (const doc of reqSnapshot.docs) {
      const req = doc.data();
      const senderProfile = await getUserProfile(req.senderId);
      requests.push({ id: doc.id, ...req, sender: senderProfile });
    }

    container.innerHTML = requests
      .map(
        (req) => `
        <div class="connection-card">
            <div class="connection-info" onclick="viewUserProfileModal('${
              req.sender.userId
            }')">
                <div class="connection-avatar">${
                  req.sender.profilePicture
                    ? `<img src="${req.sender.profilePicture}" alt="Avatar">`
                    : getInitials(req.sender.name)
                }</div>
                <div class="connection-details">
                    <h3>${req.sender.name}</h3>
                    <p>${req.sender.title}</p>
                </div>
            </div>
            <div class="connection-actions">
                <button class="btn btn-success btn-sm" onclick="acceptConnection('${
                  req.id
                }', '${req.senderId}', this)">
                    <i class="fas fa-check"></i> Accept
                </button>
                <button class="btn btn-danger btn-sm" onclick="rejectConnection('${
                  req.id
                }')">
                    <i class="fas fa-times"></i> Reject
                </button>
            </div>
        </div>
      `
      )
      .join("");
  } catch (error) {
    console.error("Error loading connection requests:", error);
  }
}

// --- 6. RECRUITER (recruiter-dashboard.html) FUNCTIONS ---

/**
 * Loads the recruiter's company profile.
 */
async function loadRecruiterProfile() {
  try {
    const profileDoc = await db.collection("recruiters").doc(currentUserId).get();
    const jobsSnap = await db
      .collection("jobs")
      .where("recruiterId", "==", currentUserId)
      .where("status", "==", "active")
      .get();

    if (!profileDoc.exists) {
      console.warn("Recruiter profile not found. Please save.");
      toggleProfileEdit("recruiter", true);
      return;
    }
    const profile = profileDoc.data();
    currentProfile = profile; // Cache profile
    myConnections = profile.connections || []; // Cache connections

    // Top nav
    document.getElementById("companyName").textContent =
      profile.companyName || "Company";
    if (profile.logo) {
      document.getElementById("companyLogoSmall").innerHTML =
        `<img src="${profile.logo}" alt="Logo">`;
    } else {
      document.getElementById("companyLogoSmall").innerHTML =
        getInitials(profile.companyName);
    }

    // Verification badge
    const badge = document.getElementById("verificationBadge");
    if (profile.verified) {
      badge.className = "verification-badge badge-verified";
      badge.innerHTML = `<i class="fas fa-check-circle"></i><span>Verified</span>`;
    } else if (profile.verificationStatus === "rejected") {
      badge.className = "verification-badge badge-rejected";
      badge.innerHTML = `<i class="fas fa-times-circle"></i><span>Rejected</span>
        <button class="btn btn-outline btn-sm" style="margin-left: 10px;" onclick="requestVerification()">Request Again</button>`;
    } else if (profile.verificationStatus === "pending") {
      badge.className = "verification-badge badge-pending";
      badge.innerHTML = `<i class="fas fa-clock"></i><span>Pending Review</span>`;
    } else {
      badge.className = "verification-badge badge-not-verified";
      badge.innerHTML = `<i class="fas fa-exclamation-circle"></i><span>Not Verified</span>
        <button class="btn btn-primary btn-sm" style="margin-left: 10px;" onclick="requestVerification()">Verify Now</button>`;
    }

    // New Profile Page Header
    document.getElementById("profileName").textContent = profile.companyName;
    document.getElementById("profileIndustry").textContent =
      profile.industry || "Industry";
    document.getElementById("profileDescription").textContent =
      profile.description || "Company description... (Edit profile to add)";
    document.getElementById("companyConnectionsCount").textContent =
      myConnections.length; // This will be updated by loadMyConnections
    document.getElementById("companyJobsCount").textContent = jobsSnap.size;

    if (profile.logo) {
      document.getElementById("companyLogoLarge").innerHTML =
        `<img src="${profile.logo}" alt="Logo" class="company-logo-large">`;
    } else {
      document.getElementById("companyLogoLarge").innerHTML =
        getInitials(profile.companyName);
    }

    // Profile page form
    document.getElementById("companyNameInput").value =
      profile.companyName || "";
    document.getElementById("companyEmail").value = profile.email || "";
    document.getElementById("companyPhone").value = profile.phone || "";
    document.getElementById("companyWebsite").value = profile.website || "";
    document.getElementById("companyLocation").value = profile.location || "";
    document.getElementById("profilePictureUrl").value = profile.logo || ""; // Load Logo URL
    document.getElementById("companyIndustry").value = profile.industry || "";
    document.getElementById("companySize").value = profile.companySize || "";
    document.getElementById("companyGST").value = profile.gst || "";
    document.getElementById("companyDescription").value =
      profile.description || "";

    toggleProfileEdit("recruiter", false);
  } catch (error) {
    console.error("Error loading recruiter profile:", error);
  }
}

/**
 * Saves the recruiter's company profile.
 */
async function saveCompanyProfile() {
  const saveBtn = document.getElementById("saveProfileBtn");
  saveBtn.disabled = true;
  saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';

  try {
    const profileData = {
      companyName: document.getElementById("companyNameInput").value.trim(),
      phone: document.getElementById("companyPhone").value.trim(),
      website: document.getElementById("companyWebsite").value.trim(),
      location: document.getElementById("companyLocation").value.trim(),
      industry: document.getElementById("companyIndustry").value.trim(),
      companySize: document.getElementById("companySize").value,
      gst: document.getElementById("companyGST").value.trim(),
      description: document.getElementById("companyDescription").value.trim(),
      
      // --- UPDATED --- Save from URL field
      logo: document.getElementById("profilePictureUrl").value.trim(),
    };

    // Save all data to Firestore
    await db
      .collection("recruiters")
      .doc(currentUserId)
      .set(profileData, { merge: true });

    // Removed alert
    loadRecruiterProfile(); // Reload
  } catch (error) {
    console.error("Error saving company profile:", error);
  } finally {
    saveBtn.disabled = false;
    saveBtn.innerHTML = '<i class="fas fa-save"></i> Save Changes';
  }
}

/**
 * Submits a request for company verification.
 */
async function requestVerification() {
  // Removed confirm
  try {
    await db.collection("recruiters").doc(currentUserId).update({
      verificationStatus: "pending",
      verificationRequestedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
    // Removed alert
    loadRecruiterProfile();
  } catch (error) {
    console.error("Error requesting verification:", error);
  }
}

/**
 * Loads dashboard stats for the recruiter.
 */
async function loadStats() {
  try {
    const jobsSnap = await db
      .collection("jobs")
      .where("recruiterId", "==", currentUserId)
      .where("status", "==", "active")
      .get();
    document.getElementById("totalJobs").textContent = jobsSnap.size;

    const appSnap = await db
      .collection("applications")
      .where("recruiterId", "==", currentUserId)
      .get();
    document.getElementById("totalApplications").textContent = appSnap.size;

    // This is just a visual count. loadMyConnections will fetch the true number.
    document.getElementById("totalConnections").textContent =
      myConnections.length;
  } catch (error) {
    console.error("Error loading stats:", error);
  }
}

function openPostJobModal() {
  currentJobId = null;
  document.getElementById("postJobForm").reset();
  document.getElementById("jobModalTitle").textContent = "Post New Job";
  document.getElementById("postJobError").style.display = 'none'; // Hide error
  document.getElementById("postJobModal").style.display = "block";
}
function closePostJobModal() {
  document.getElementById("postJobModal").style.display = "none";
}

/**
 * Submits a new or edited job post.
 */
async function submitJobPost(event) {
  event.preventDefault();
  if (!currentProfile || !currentProfile.companyName) {
    showError("postJobError", "Company profile is not loaded. Please refresh.");
    return;
  }

  const submitBtn = event.target.querySelector('button[type="submit"]');
  submitBtn.disabled = true;

  try {
    const jobData = {
      recruiterId: currentUserId,
      companyName: currentProfile.companyName,
      title: document.getElementById("jobTitle").value.trim(),
      location: document.getElementById("jobLocation").value.trim(),
      jobType: document.getElementById("jobType").value,
      experience: document.getElementById("jobExperience").value.trim(),
      salary: document.getElementById("jobSalary").value.trim(),
      description: document.getElementById("jobDescription").value.trim(),
      requirements: document
        .getElementById("jobRequirements")
        .value.split("\n")
        .filter(Boolean),
      status: "active",
      postedDate: firebase.firestore.FieldValue.serverTimestamp(),
    };

    if (document.getElementById("jobExpiry").value) {
      jobData.expiryDate = new Date(document.getElementById("jobExpiry").value);
    }

    if (currentJobId) {
      // Update existing job
      delete jobData.postedDate; // Don't update posted date
      await db.collection("jobs").doc(currentJobId).update(jobData);
      // Removed alert
    } else {
      // Create new job
      jobData.applicationsCount = 0;
      await db.collection("jobs").add(jobData);
      // Removed alert
    }

    closePostJobModal();
    loadRecruiterJobs();
    loadStats();
  } catch (error) {
    console.error("Error posting job:", error);
    showError("postJobError", "Failed to post job. Please try again.");
  } finally {
    submitBtn.disabled = false;
  }
}

/**
 * Loads the recruiter's job postings.
 */
async function loadRecruiterJobs() {
  const jobsList = document.getElementById("jobsList");
  jobsList.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading jobs...</p></div>`;
  try {
    const jobsSnapshot = await db
      .collection("jobs")
      .where("recruiterId", "==", currentUserId)
      .get();

    let jobs = jobsSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    jobs.sort(
      (a, b) =>
        (b.postedDate?.toMillis() || 0) - (a.postedDate?.toMillis() || 0)
    );

    // Populate filter dropdown
    const filterSelect = document.getElementById("jobApplicationFilter");
    filterSelect.innerHTML = `<option value="">All Jobs</option>`;
    jobs.forEach((job) => {
      filterSelect.innerHTML += `<option value="${job.id}">${job.title}</option>`;
    });

    if (jobs.length === 0) {
      jobsList.innerHTML = `<div class="empty-state">
          <i class="fas fa-briefcase"></i><h3>No Jobs Posted</h3>
          <p>Post a new job to find candidates.</p>
        </div>`;
      return;
    }

    jobsList.innerHTML = jobs
      .map(
        (job) => `
        <div class="job-post-card">
            <div class="job-post-header">
                <div class="job-post-title">
                    <h3>${job.title}</h3>
                    <span class="status-badge status-${
                      job.status === "active" ? "success" : "pending"
                    }">${job.status}</span>
                </div>
            </div>
            <div class="job-meta">
                <div class="job-meta-item"><i class="fas fa-map-marker-alt"></i> ${
                  job.location
                }</div>
                <div class="job-meta-item"><i class="fas fa-briefcase"></i> ${
                  job.jobType
                }</div>
                <div class="job-meta-item"><i class="fas fa-users"></i> ${
                  job.applicationsCount || 0
                } Applicants</div>
                <div class="job-meta-item"><i class="fas fa-calendar-alt"></i> Posted: ${formatDate(
                  job.postedDate
                )}</div>
            </div>
            <div class="job-actions">
                <button class="btn btn-primary btn-sm" onclick="editJob('${
                  job.id
                }')"><i class="fas fa-edit"></i> Edit</button>
                <button class="btn btn-danger btn-sm" onclick="closeJob('${
                  job.id
                }')"><i class="fas fa-times-circle"></i> Close</button>
            </div>
        </div>
      `
      )
      .join("");
  } catch (error) {
    console.error("Error loading jobs:", error);
    jobsList.innerHTML = `<div class="empty-state">
      <i class="fas fa-exclamation-circle"></i><h3>Error Loading Jobs</h3>
      <p>Please check your connection and try again.</p>
    </div>`;
  }
}

/**
 * Fills the job modal for editing.
 * @param {string} jobId - The ID of the job to edit.
 */
async function editJob(jobId) {
  try {
    const jobDoc = await db.collection("jobs").doc(jobId).get();
    if (!jobDoc.exists) return;
    const job = jobDoc.data();

    currentJobId = jobId;
    document.getElementById("jobModalTitle").textContent = "Edit Job Post";
    document.getElementById("jobTitle").value = job.title;
    document.getElementById("jobLocation").value = job.location;
    document.getElementById("jobType").value = job.jobType;
    document.getElementById("jobExperience").value = job.experience || "";
    document.getElementById("jobSalary").value = job.salary || "";
    document.getElementById("jobDescription").value = job.description;
    document.getElementById("jobRequirements").value = (
      job.requirements || []
    ).join("\n");
    if (job.expiryDate) {
      document.getElementById("jobExpiry").value = new Date(
        job.expiryDate.toDate()
      )
        .toISOString()
        .split("T")[0];
    }
    
    document.getElementById("postJobError").style.display = 'none'; // Hide error
    document.getElementById("postJobModal").style.display = "block";
  } catch (error) {
    console.error("Error editing job:", error);
  }
}

/**
 * Sets a job's status to 'closed'.
 * @param {string} jobId - The ID of the job to close.
 */
async function closeJob(jobId) {
  // Removed confirm
  try {
    await db.collection("jobs").doc(jobId).update({ status: "closed" });
    // Removed alert
    loadRecruiterJobs();
  } catch (error) {
    console.error("Error closing job:", error);
  }
}

/**
 * Loads applications for the recruiter.
 */
async function loadRecruiterApplications() {
  const container = document.getElementById("applicationsContainer");
  container.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading applications...</p></div>`;

  const jobIdFilter = document.getElementById("jobApplicationFilter").value;

  try {
    let query = db
      .collection("applications")
      .where("recruiterId", "==", currentUserId);
    if (jobIdFilter) {
      query = query.where("jobId", "==", jobIdFilter);
    }

    const appSnapshot = await query.get();

    let applications = [];
    for (const doc of appSnapshot.docs) {
      const appData = doc.data();
      const [jobDoc, applicantDoc] = await Promise.all([
        db.collection("jobs").doc(appData.jobId).get(),
        db.collection("jobseekers").doc(appData.jobseekerId).get(),
      ]);

      if (jobDoc.exists && applicantDoc.exists) {
        applications.push({
          id: doc.id,
          ...appData,
          job: jobDoc.data(),
          applicant: applicantDoc.data(),
        });
      }
    }
    applications.sort(
      (a, b) =>
        (b.appliedDate?.toMillis() || 0) - (a.appliedDate?.toMillis() || 0)
    );

    if (applications.length === 0) {
      container.innerHTML = `<div class="empty-state">
          <i class="fas fa-file-alt"></i><h3>No Applications Found</h3>
          <p>No candidates have applied to this job yet.</p>
        </div>`;
      return;
    }

    container.innerHTML = applications
      .map(
        (app) => `
        <div class="application-card">
            <div class="applicant-info" onclick="viewUserProfileModal('${
              app.jobseekerId
            }')">
                <div class="applicant-avatar">${
                  app.applicant.profilePicture
                    ? `<img src="${app.applicant.profilePicture}" alt="Avatar">`
                    : getInitials(app.applicant.fullName)
                }</div>
                <div class="applicant-details">
                    <h3>${app.applicant.fullName}</h3>
                    <p>${app.applicant.title || "Job Seeker"}</p>
                    <p style="font-size: 13px; margin-top: 5px;">Applied for: <strong>${
                      app.job.title
                    }</strong></p>
                </div>
            </div>
            <div class="application-status">
                <span class="status-badge status-${
                  app.status
                }">${app.status.toUpperCase()}</span>
            </div>
            <div class="application-actions">
                <button class="btn btn-primary btn-sm" onclick="viewApplication('${
                  app.id
                }')"><i class="fas fa-eye"></i> View</button>
                <button class="btn btn-success btn-sm" onclick="updateApplicationStatus('${
                  app.id
                }', 'shortlisted', '${app.jobseekerId}', '${app.job.title}')">
                  <i class="fas fa-check"></i> Shortlist
                </button>
                <button class="btn btn-danger btn-sm" onclick="updateApplicationStatus('${
                  app.id
                }', 'rejected', '${app.jobseekerId}', '${app.job.title}')">
                  <i class="fas fa-times"></i> Reject
                </button>
            </div>
        </div>
      `
      )
      .join("");
  } catch (error) {
    console.error("Error loading applications:", error);
    container.innerHTML = `<div class="empty-state">
      <i class="fas fa-exclamation-circle"></i><h3>Error Loading Applications</h3>
      <p>Please try again later.</p>
    </div>`;
  }
}

/**
 * Opens the application detail modal for recruiters.
 * @param {string} appId - The ID of the application.
 */
async function viewApplication(appId) {
  try {
    const appDoc = await db.collection("applications").doc(appId).get();
    if (!appDoc.exists) return;

    const app = appDoc.data();
    const applicantDoc = await db
      .collection("jobseekers")
      .doc(app.jobseekerId)
      .get();
    const applicant = applicantDoc.data();
    const jobDoc = await db.collection("jobs").doc(app.jobId).get();
    const job = jobDoc.data();

    const body = document.getElementById("applicationDetailBody");
    body.innerHTML = `
            <div style="text-align: center; margin-bottom: 20px;">
                <h3>${applicant.fullName}</h3>
                <p>${applicant.title || "Job Seeker"}</p>
                <p>${applicant.email} | ${applicant.phone || "No phone"}</p>
            </div>
            <div class="profile-modal-section">
                <h4>Cover Letter</h4>
                <p>${
                  app.coverLetter.replace(/\n/g, "<br>") ||
                  "No cover letter provided."
                }</p>
            </div>
            <div class="profile-modal-section">
                <h4>Resume</h4>
                <p><a href="${
                  app.resume
                }" target="_blank">View Applicant's Resume</a></p>
            </div>
            <div class="profile-modal-section">
                <h4>Skills</h4>
                <div class="profile-modal-skills">
                    ${
                      (applicant.skills || [])
                        .map((skill) => `<span class="skill-tag">${skill}</span>`)
                        .join("") || "<p>No skills listed.</p>"
                    }
                </div>
            </div>
            <div style="display: flex; gap: 10px; margin-top: 20px;">
                <button class="btn btn-success" onclick="updateApplicationStatus('${appId}', 'shortlisted', '${app.jobseekerId}', '${job.title}')">Shortlist</button>
                <button class="btn btn-danger" onclick="updateApplicationStatus('${appId}', 'rejected', '${app.jobseekerId}', '${job.title}')">Reject</button>
                <button class="btn btn-primary" onclick="replyToMessage('${
                  app.jobseekerId
                }', 'Application for ${
      job.title
    }')">Message</button>
            </div>
        `;

    document.getElementById("viewApplicationModal").style.display = "block";

    // Mark as reviewed
    if (app.status === "pending") {
      await db.collection("applications").doc(appId).update({ status: "reviewed" });
      loadRecruiterApplications();
    }
  } catch (error) {
    console.error("Error viewing application:", error);
  }
}

function closeApplicationModal() {
  document.getElementById("viewApplicationModal").style.display = "none";
}

/**
 * Updates the status of an application and notifies the jobseeker.
 * @param {string} appId - The ID of the application.
 * @param {'shortlisted' | 'rejected'} status - The new status.
 * @param {string} jobseekerId - The ID of the jobseeker to notify.
 * @param {string} jobTitle - The title of the job.
 */
async function updateApplicationStatus(appId, status, jobseekerId, jobTitle) {
    // Removed confirm
    try {
        await db.collection("applications").doc(appId).update({ status: status });
        
        // --- NEW: Send notification to jobseeker ---
        let message = `Your application for ${jobTitle} has been ${status}.`;
        if (status === 'shortlisted') {
          message = `Congratulations! You've been shortlisted for ${jobTitle}.`;
        }
        await createNotification(jobseekerId, message);
        
        // Removed alert
        closeApplicationModal();
        loadRecruiterApplications();
    } catch (error) {
        console.error("Error updating status:", error);
    }
}


/**
 * Loads messages for the recruiter.
 */
async function loadRecruiterMessages() {
  const messageList = document.getElementById("messageList");
  messageList.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading messages...</p></div>`;
  try {
    const messagesSnapshot = await db
      .collection("messages")
      .where("receiverId", "==", currentUserId)
      .get();

    let messages = [];
    for (const doc of messagesSnapshot.docs) {
      const msg = doc.data();
      const senderProfile = await getUserProfile(msg.senderId);
      messages.push({ id: doc.id, ...msg, senderName: senderProfile.name });
    }
    messages.sort(
      (a, b) =>
        (b.timestamp?.toMillis() || 0) - (a.timestamp?.toMillis() || 0)
    );

    if (messages.length === 0) {
      messageList.innerHTML = `<div class="empty-state">
          <i class="fas fa-envelope"></i><h3>No Messages</h3>
          <p>You have no messages in your inbox.</p>
        </div>`;
      return;
    }

    messageList.innerHTML = messages
      .map(
        (msg) => `
        <div class="message-card ${
          !msg.read ? "unread" : ""
        }" onclick="openMessage('${msg.id}')">
            <div class="message-header">
                <span class="message-sender">${msg.senderName}</span>
                <span class="message-time">${formatDate(msg.timestamp)}</span>
            </div>
            <div class="message-subject">${msg.subject}</div>
            <div class="message-preview">${msg.message.substring(0, 100)}...</div>
        </div>
      `
      )
      .join("");
  } catch (error) {
    console.error("Error loading messages:", error);
    messageList.innerHTML = `<div class="empty-state">
      <i class="fas fa-exclamation-circle"></i><h3>Error Loading Messages</h3>
      <p>Please try again later.</p>
    </div>`;
  }
}

/**
 * Loads pending connection requests for the recruiter.
 */
async function loadRecruiterConnectionRequests() {
  const container = document.getElementById("connectionRequestsContainer");
  container.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading requests...</p></div>`;
  try {
    const reqSnapshot = await db
      .collection("connectionRequests")
      .where("receiverId", "==", currentUserId)
      .where("status", "==", "pending")
      .get();

    if (reqSnapshot.empty) {
      container.innerHTML = `<div class="empty-state" style="padding: 20px;">
        <i class="fas fa-user-plus" style="font-size: 40px;"></i>
        <h3 style="font-size: 18px;">No Pending Requests</h3>
      </div>`;
      return;
    }

    let requests = [];
    for (const doc of reqSnapshot.docs) {
      const req = doc.data();
      const senderProfile = await getUserProfile(req.senderId);
      requests.push({ id: doc.id, ...req, sender: senderProfile });
    }

    container.innerHTML = requests
      .map(
        (req) => `
        <div class="connection-card">
            <div class="connection-info" onclick="viewUserProfileModal('${
              req.sender.userId
            }')">
                <div class="connection-avatar">${
                  req.sender.profilePicture
                    ? `<img src="${req.sender.profilePicture}" alt="Avatar">`
                    : getInitials(req.sender.name)
                }</div>
                <div class="connection-details">
                    <h3>${req.sender.name}</h3>
                    <p>${req.sender.title}</p>
                </div>
            </div>
            <div class="connection-actions">
                <button class="btn btn-success btn-sm" onclick="acceptConnection('${
                  req.id
                }', '${req.senderId}', this)">
                    <i class="fas fa-check"></i> Accept
                </button>
                <button class="btn btn-danger btn-sm" onclick="rejectConnection('${
                  req.id
                }')">
                    <i class="fas fa-times"></i> Reject
                </button>
            </div>
        </div>
      `
      )
      .join("");
  } catch (error) {
    console.error("Error loading connection requests:", error);
  }
}

// --- 7. SHARED DASHBOARD FUNCTIONS (Jobseeker & Recruiter) ---

/**
 * Helper function to get the user's latest connection list from the DB.
 * This is used to prevent race conditions.
 */
async function getFreshConnections(role) {
  const myRole = role === 'recruiter' ? 'recruiters' : 'jobseekers';
  try {
    const profileDoc = await db.collection(myRole).doc(currentUserId).get();
    if (profileDoc.exists) {
      const connections = profileDoc.data().connections || [];
      // Update global state
      myConnections = connections;
      currentProfile.connections = connections;
      return connections;
    }
    return [];
  } catch (error) {
    console.error("Error fetching fresh connections:", error);
    return myConnections; // Return stale list as a fallback
  }
}


function openMessageModal() {
  document.getElementById("messageModal").style.display = "block";
}
function closeMessageModal() {
  document.getElementById("messageModal").style.display = "none";
}

/**
 * --- NEW: Opens the Smart Compose Modal ---
 */
function openComposeMessage() {
  document.getElementById("smartComposeModal").style.display = "block";
  document.getElementById("composeMessageForm").reset();
  document.getElementById("messageRecipient").value = "";
  document.getElementById("messageRecipientSearch").disabled = false;
  document.getElementById("messageRecipientResults").style.display = "none";
}
function closeComposeModal() {
  document.getElementById("smartComposeModal").style.display = "none";
}

/**
 * Opens a message in a modal.
 * @param {string} messageId - The ID of the message to open.
 */
async function openMessage(messageId) {
  try {
    const msgDoc = await db.collection("messages").doc(messageId).get();
    if (!msgDoc.exists) return;
    const msg = msgDoc.data();

    if (!msg.read) {
      await db.collection("messages").doc(messageId).update({ read: true });
      // Reload messages in background
      if (currentUserRole === 'jobseeker') loadJobseekerMessages();
      else if (currentUserRole === 'recruiter') loadRecruiterMessages();
    }

    const senderProfile = await getUserProfile(msg.senderId);

    document.getElementById("messageModalTitle").textContent = msg.subject;
    document.getElementById("messageModalBody").innerHTML = `
        <div style="margin-bottom: 20px; padding-bottom: 20px; border-bottom: 1px solid var(--border-color);">
            <p><strong>From:</strong> ${senderProfile.name}</p>
            <p><strong>Subject:</strong> ${msg.subject}</p>
            <p style="color: var(--light-text); font-size: 13px;">${formatDate(
              msg.timestamp
            )}</p>
        </div>
        <div style="line-height: 1.8;">${msg.message.replace(
          /\n/g,
          "<br>"
        )}</div>
        <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid var(--border-color);">
            <button class="btn btn-primary" onclick="replyToMessage('${
              msg.senderId
            }', '${senderProfile.name.replace(/'/g, "\\'")}', '${msg.subject.replace(/'/g, "\\'")}')">Reply</button>
        </div>
    `;
    openMessageModal();
  } catch (error) {
    console.error("Error opening message:", error);
  }
}

/**
 * --- UPDATED: Pre-fills the smart compose modal ---
 * @param {string} recipientId - The user ID of the recipient.
 * @param {string} recipientName - The name of the recipient.
 * @param {string} subject - The subject of the original message.
 */
function replyToMessage(recipientId, recipientName, subject) {
  closeMessageModal();
  openComposeMessage();
  
  // Pre-fill fields
  document.getElementById("messageRecipientSearch").value = recipientName;
  document.getElementById("messageRecipientSearch").disabled = true;
  document.getElementById("messageRecipient").value = recipientId;
  document.getElementById("messageSubject").value = subject.startsWith("Re: ")
    ? subject
    : "Re: " + subject;
}

/**
 * --- NEW: Searches for users to message ---
 */
async function searchMessageRecipients() {
  const searchInput = document.getElementById("messageRecipientSearch");
  const resultsDropdown = document.getElementById("messageRecipientResults");
  const searchTerm = searchInput.value.toLowerCase();

  if (searchTerm.length < 2) {
    resultsDropdown.style.display = "none";
    recipientSearchCache = [];
    return;
  }

  // Simple cache to prevent re-querying on every keystroke
  if (recipientSearchCache.length > 0 && searchTerm.includes(recipientSearchCache[0]?.searchTerm)) {
    filterRecipientCache(searchTerm);
    return;
  }

  resultsDropdown.style.display = "block";
  resultsDropdown.innerHTML = `<div class="search-result-item"><span>Loading...</span></div>`;

  let users = [];
  
  // Search jobseekers
  const jsQuery = db.collection("jobseekers")
    .where('fullName', '>=', searchTerm)
    .where('fullName', '<=', searchTerm + '\uf8ff');
  const jsSnapshot = await jsQuery.get();
  jsSnapshot.forEach(doc => {
    if (doc.id !== currentUserId) {
      users.push({ id: doc.id, name: doc.data().fullName, title: doc.data().email });
    }
  });

  // Search recruiters
  const recQuery = db.collection("recruiters")
    .where('companyName', '>=', searchTerm)
    .where('companyName', '<=', searchTerm + '\uf8ff');
  const recSnapshot = await recQuery.get();
  recSnapshot.forEach(doc => {
    if (doc.id !== currentUserId) {
      users.push({ id: doc.id, name: doc.data().companyName, title: doc.data().email });
    }
  });

  recipientSearchCache = users.map(u => ({ ...u, searchTerm })); // Store results
  filterRecipientCache(searchTerm);
}

/**
 * --- NEW: Helper for message search ---
 */
function filterRecipientCache(searchTerm) {
  const resultsDropdown = document.getElementById("messageRecipientResults");
  const filteredUsers = recipientSearchCache.filter(u => 
    u.name.toLowerCase().includes(searchTerm) || 
    u.title.toLowerCase().includes(searchTerm)
  );

  if (filteredUsers.length === 0) {
    resultsDropdown.innerHTML = `<div class="search-result-item"><span>No users found.</span></div>`;
    return;
  }

  resultsDropdown.innerHTML = filteredUsers.map(user => `
    <div class="search-result-item" onclick="selectMessageRecipient('${user.id}', '${user.name.replace(/'/g, "\\'")}')">
      <p>${user.name}</p>
      <span>${user.title}</span>
    </div>
  `).join('');
}

/**
 * --- NEW: Helper to select a message recipient ---
 */
function selectMessageRecipient(id, name) {
  document.getElementById("messageRecipientSearch").value = name;
  document.getElementById("messageRecipient").value = id;
  document.getElementById("messageRecipientResults").style.display = "none";
}

/**
 * --- UPDATED: Sends a message from the smart compose modal ---
 */
async function sendMessage(event) {
  event.preventDefault();
  const recipientId = document.getElementById("messageRecipient").value.trim();
  const subject = document.getElementById("messageSubject").value.trim();
  const message = document.getElementById("messageContent").value.trim();
  
  if (!recipientId || !subject || !message) {
      console.error("Please select a recipient and fill in all fields.");
      // We don't have an error div here, so just log to console
      return;
  }
  
  const sendBtn = document.getElementById("sendMessageBtn");
  sendBtn.disabled = true;
  sendBtn.textContent = "Sending...";

  try {
      await db.collection("messages").add({
          senderId: currentUserId,
          receiverId: recipientId,
          subject: subject,
          message: message,
          read: false,
          timestamp: firebase.firestore.FieldValue.serverTimestamp(),
      });
      // Removed alert
      closeComposeModal();
  } catch (error) {
      console.error("Error sending message:", error);
      // Removed alert
  } finally {
    sendBtn.disabled = false;
    sendBtn.textContent = "Send Message";
  }
}


/**
 * ---!!!--- FULLY REVISED FUNCTION (Bug Fix) ---!!!---
 * Loads users for the 'Find' tab.
 * @param {'jobseeker' | 'recruiter'} role - The role of the current user.
 */
async function loadFindUsers(role) {
  const container = document.getElementById("findUsersContainer");
  container.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading users...</p></div>`;
  const searchTerm = document
    .getElementById("findUserSearch")
    .value.toLowerCase();

  try {
    // ---!!!--- NEW LOGIC TO GET ALL CONNECTIONS ---!!!---
    // 1. Get connections from my profile (people who I accepted)
    const myProfileConnections = await getFreshConnections(role); 
    
    // 2. Get connections from accepted requests *I sent*
    const acceptedRequestsSnap = await db.collection("connectionRequests")
      .where("senderId", "==", currentUserId)
      .where("status", "==", "accepted")
      .get();
    const acceptedRequestIds = acceptedRequestsSnap.docs.map(doc => doc.data().receiverId);
    
    // 3. Combine them
    const allConnectionIds = [...new Set([...myProfileConnections, ...acceptedRequestIds])];
    // ---!!!--- END NEW LOGIC ---!!!---

    let users = [];

    // Fetch jobseekers
    const jsSnapshot = await db.collection("jobseekers").get();
    jsSnapshot.forEach((doc) => {
      // Use the new complete list to filter
      if (doc.id !== currentUserId && !allConnectionIds.includes(doc.id)) { 
        const data = doc.data();
        users.push({
          userId: doc.id,
          name: data.fullName,
          title: data.title || "Job Seeker",
          role: "jobseeker",
          profilePicture: data.profilePicture,
        });
      }
    });

    // Fetch recruiters
    const recSnapshot = await db.collection("recruiters").get();
    recSnapshot.forEach((doc) => {
      // Use the new complete list to filter
      if (doc.id !== currentUserId && !allConnectionIds.includes(doc.id)) { 
        const data = doc.data();
        users.push({
          userId: doc.id,
          name: data.companyName,
          title: data.industry || "Recruiter",
          role: "recruiter",
          profilePicture: data.logo,
        });
      }
    });

    // Filter by search term
    if (searchTerm) {
      users = users.filter(
        (u) =>
          u.name.toLowerCase().includes(searchTerm) ||
          u.title.toLowerCase().includes(searchTerm)
      );
    }

    if (users.length === 0) {
      container.innerHTML = `<div class="empty-state"><i class="fas fa-users"></i><h3>No Users Found</h3></div>`;
      return;
    }

    // Check connection status for *pending* requests *I* sent
    const reqSentSnapshot = await db
      .collection("connectionRequests")
      .where("senderId", "==", currentUserId)
      .where("status", "==", "pending") // Only care about pending
      .get();
    const sentRequests = reqSentSnapshot.docs.map(
      (doc) => doc.data().receiverId
    );

    container.innerHTML = users
      .map((user) => {
        let buttonHtml = "";
        if (sentRequests.includes(user.userId)) {
          buttonHtml = `<button class="btn btn-outline btn-sm" disabled>Pending</button>`;
        } else {
          buttonHtml = `<button class="btn btn-primary btn-sm" onclick="sendConnectionRequest('${user.userId}')">
                <i class="fas fa-user-plus"></i> Connect
              </button>`;
        }

        return `
        <div class="connection-card">
            <div class="connection-info" onclick="viewUserProfileModal('${
              user.userId
            }')">
                <div class="connection-avatar">${
                  user.profilePicture
                    ? `<img src="${user.profilePicture}" alt="Avatar">`
                    : getInitials(user.name)
                }</div>
                <div class="connection-details">
                    <h3>${user.name}</h3>
                    <p>${user.title}</p>
                </div>
            </div>
            <div class="connection-actions">
                ${buttonHtml}
            </div>
        </div>
      `;
      })
      .join("");
  } catch (error) {
    console.error("Error finding users:", error);
  }
}

/**
 * ---!!!--- FULLY REVISED FUNCTION (Bug Fix) ---!!!---
 * Loads the user's existing connections.
 * @param {'jobseeker' | 'recruiter'} role - The role of the current user.
 */
async function loadMyConnections(role) {
  const container = document.getElementById("myConnectionsContainer");
  container.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading connections...</p></div>`;
  
  try {
    // 1. Get connections from my profile (people who I accepted)
    const myProfileConnections = await getFreshConnections(role); // This already returns the array
    
    // 2. Get connections from accepted requests *I sent*
    const acceptedRequestsSnap = await db.collection("connectionRequests")
      .where("senderId", "==", currentUserId)
      .where("status", "==", "accepted")
      .get();
      
    const acceptedRequestIds = acceptedRequestsSnap.docs.map(doc => doc.data().receiverId);

    // 3. Combine them and remove duplicates
    const allConnectionIds = [...new Set([...myProfileConnections, ...acceptedRequestIds])];

    // Update profile count (visual only)
    if (role === 'jobseeker' && document.getElementById("connectionsCount")) {
        document.getElementById("connectionsCount").textContent = allConnectionIds.length;
    } else if (role === 'recruiter' && document.getElementById("companyConnectionsCount")) {
        document.getElementById("companyConnectionsCount").textContent = allConnectionIds.length;
        document.getElementById("totalConnections").textContent = allConnectionIds.length;
    }


    if (allConnectionIds.length === 0) {
      container.innerHTML = `<div class="empty-state" style="padding: 20px;">
          <i class="fas fa-users" style="font-size: 40px;"></i>
          <h3 style="font-size: 18px;">No Connections</h3>
          <p>Use the 'Find' tab to build your network.</p>
        </div>`;
      return;
    }

    let connectionProfiles = [];
    for (const userId of allConnectionIds) { 
      const profile = await getUserProfile(userId);
      connectionProfiles.push(profile);
    }

    container.innerHTML = connectionProfiles
      .map(
        (user) => `
        <div class="connection-card">
            <div class="connection-info" onclick="viewUserProfileModal('${
              user.userId
            }')">
                <div class="connection-avatar">${
                  user.profilePicture
                    ? `<img src="${user.profilePicture}" alt="Avatar">`
                    : getInitials(user.name)
                }</div>
                <div class="connection-details">
                    <h3>${user.name}</h3>
                    <p>${user.title}</p>
                </div>
            </div>
            <div class="connection-actions">
                <button class="btn btn-primary btn-sm" onclick="replyToMessage('${
                  user.userId
                }', '${user.name.replace(/'/g, "\\'")}', 'Connecting')">
                  <i class="fas fa-envelope"></i> Message
                </button>
            </div>
        </div>
    `
      )
      .join("");
  } catch (error) {
    console.error("Error loading connections:", error);
  }
}

/**
 * Sends a connection request to another user.
 * @param {string} receiverId - The user ID to send the request to.
 */
async function sendConnectionRequest(receiverId) {
  try {
    await db.collection("connectionRequests").add({
      senderId: currentUserId,
      receiverId: receiverId,
      status: "pending",
      timestamp: firebase.firestore.FieldValue.serverTimestamp(),
    });
    // Removed alert
    loadFindUsers(currentUserRole); // <-- FIXED
  } catch (error) {
    console.error("Error sending request:", error);
  }
}

/**
 * ---!!!--- FULLY REVISED FUNCTION (Bug Fix) ---!!!---
 * Accepts a connection request.
 * @param {string} requestId - The ID of the connection request document.
 * @param {string} senderId - The user ID of the person who sent the request.
 */
async function acceptConnection(requestId, senderId, btnEl) {
  // btnEl is optional — the button element that was clicked (so we can
  // disable it while the async operation runs to improve UX).
  let originalBtnDisabled = null;
  try {
    if (btnEl) {
      try {
        originalBtnDisabled = btnEl.disabled;
        btnEl.disabled = true;
        btnEl.classList.add('processing');
      } catch (e) {
        // if DOM manipulation fails, continue without blocking the flow
        console.warn('Could not set button disabled state:', e);
      }
    }
    // Ensure we have a role for the current user. In some race conditions
    // the auth listener may not have populated `currentUserRole` yet, so
    // fall back to reading the users doc directly.
    let roleToUse = currentUserRole;
    if (!roleToUse) {
      try {
        const userDoc = await db.collection('users').doc(currentUserId).get();
        if (userDoc.exists && userDoc.data().role) {
          roleToUse = userDoc.data().role;
          currentUserRole = roleToUse; // cache for subsequent calls
        } else {
          console.error('Unable to determine user role; cannot accept connection.');
          return;
        }
      } catch (e) {
        console.error('Error fetching user role fallback:', e);
        return;
      }
    }

    const myRoleCollection = roleToUse === 'recruiter' ? 'recruiters' : 'jobseekers';
    const myRoleName = roleToUse;
    console.log('acceptConnection start', { requestId, senderId, currentUserId, roleToUse });

    // Ensure we have the currentProfile cached; if not, fetch it so we can use
    // its display name when creating notifications and for debugging.
    if (!currentProfile || currentProfile.userId !== currentUserId) {
      try {
        const profileDoc = await db.collection(myRoleCollection).doc(currentUserId).get();
        if (profileDoc.exists) currentProfile = profileDoc.data();
      } catch (e) {
        console.warn('Could not fetch currentProfile fallback:', e);
      }
    }
    
    // Create a batch to ensure all writes succeed together
    const batch = db.batch();

    // 1. Validate request exists and belongs to the current user
    const requestRef = db.collection("connectionRequests").doc(requestId);
    const requestDoc = await requestRef.get();
    if (!requestDoc.exists) {
      console.error('Connection request not found:', requestId);
      return;
    }
    console.log('Found connection request:', requestDoc.id, requestDoc.data());
    const requestData = requestDoc.data();
    if (requestData.receiverId !== currentUserId) {
      console.error('Permission denied: current user is not the receiver of this request.');
      return;
    }

  // 2. Update request status
    batch.update(requestRef, { status: "accepted" });

    // 2. Add to current user's connections array
    const myProfileRef = db.collection(myRoleCollection).doc(currentUserId);
    batch.update(myProfileRef, {
      connections: firebase.firestore.FieldValue.arrayUnion(senderId),
    });

    // 3. Send notification to the sender
    const myName = (currentUserRole === 'recruiter' ? currentProfile.companyName : currentProfile.fullName) || "A new connection";
    const notificationRef = db.collection("notifications").doc(); // Create new doc ref
    batch.set(notificationRef, {
      receiverId: senderId,
      message: `${myName} accepted your connection request.`,
      read: false,
      timestamp: firebase.firestore.FieldValue.serverTimestamp(),
    });

  // 4. Commit all changes at once
  await batch.commit();
  console.log('Connection accepted and batch committed for request', requestId);
    
    // 5. Reload connection-related UI parts. Use the resolved role name.
    if (myRoleName === 'recruiter') {
      loadRecruiterConnectionRequests();
      loadMyConnections(myRoleName);
      if (typeof loadRecruiterProfile === 'function') loadRecruiterProfile(); // Update stats
    } else {
      loadJobseekerConnectionRequests();
      loadMyConnections(myRoleName);
      if (typeof loadUserProfile === 'function') loadUserProfile(); // Update stats
    }
    if (typeof loadFindUsers === 'function') loadFindUsers(myRoleName); // Reload the 'Find' tab
    
  } catch (error) {
    // This will now provide a much more useful error in the console
    console.error("Error accepting connection:", error);
  } finally {
    // Re-enable the button and remove processing class
    if (btnEl) {
      try {
        btnEl.disabled = !!originalBtnDisabled;
        btnEl.classList.remove('processing');
      } catch (e) {
        console.warn('Could not restore button state:', e);
      }
    }
  }
}


/**
 * Rejects a connection request.
 * @param {string} requestId - The ID of the connection request document.
 */
async function rejectConnection(requestId) {
  try {
    await db.collection("connectionRequests").doc(requestId).update({
      status: "rejected",
    });
    // Removed alert
    // Reload requests
    // ---!!!--- NEW RELIABLE ROLE CHECK ---!!!---
    if (currentUserRole === 'recruiter') loadRecruiterConnectionRequests();
    else loadJobseekerConnectionRequests();
  } catch (error) {
    console.error("Error rejecting connection:", error);
  }
}

/**
 * A helper function to get any user's basic profile info.
 * @param {string} userId - The ID of the user to fetch.
 * @returns {object} An object with userId, name, title, role, and profilePicture.
 */
async function getUserProfile(userId) {
  const userDoc = await db.collection("users").doc(userId).get();
  if (!userDoc.exists)
    return { userId, name: "Unknown", title: "", role: "" };

  const userData = userDoc.data();
  let profile = {
    userId,
    name: "Unknown",
    title: "",
    role: userData.role,
    profilePicture: null,
    profileData: {}
  };

  if (userData.role === "jobseeker") {
    const jsDoc = await db.collection("jobseekers").doc(userId).get();
    if (jsDoc.exists) {
      profile.name = jsDoc.data().fullName;
      profile.title = jsDoc.data().title || "Job Seeker";
      profile.profileData = jsDoc.data();
      profile.profilePicture = jsDoc.data().profilePicture;
    }
  } else if (userData.role === "recruiter") {
    const recDoc = await db.collection("recruiters").doc(userId).get();
    if (recDoc.exists) {
      profile.name = recDoc.data().companyName;
      profile.title = recDoc.data().industry || "Recruiter";
      profile.profileData = recDoc.data();
      profile.profilePicture = recDoc.data().logo;
    }
  } else if (userData.role === "admin") {
    profile.name = "Admin";
    profile.title = "System Administrator";
  }
  return profile;
}

/**
 * Opens a modal displaying a user's public profile.
 * @param {string} userId - The ID of the user to display.
 */
async function viewUserProfileModal(userId) {
  const modalBody = document.getElementById("userProfileModalBody");
  modalBody.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading profile...</p></div>`;
  document.getElementById("userProfileModal").style.display = "block";

  try {
    const profile = await getUserProfile(userId);
    let html = `
            <div class="profile-modal-avatar">${
              profile.profilePicture
                ? `<img src="${profile.profilePicture}" alt="Avatar">`
                : getInitials(profile.name)
            }</div>
            <div class="profile-modal-header">
                <h3>${profile.name}</h3>
                <p>${profile.title}</p>
            </div>
        `;

    if (profile.role === "jobseeker") {
      html += `
                <div class="profile-modal-section">
                    <h4>About</h4>
                    <p>${
                      profile.profileData.bio || "No bio provided."
                    }</p>
                </div>
                <div class="profile-modal-section">
                    <h4>Location</h4>
                    <p>${
                      profile.profileData.location || "Not specified."
                    }</p>
                </div>
                <div class="profile-modal-section">
                    <h4>Skills</h4>
                    <div class="profile-modal-skills">
                        ${
                          (profile.profileData.skills || [])
                            .map(
                              (skill) => `<span class="skill-tag">${skill}</span>`
                            )
                            .join("") || "<p>No skills listed.</p>"
                        }
                    </div>
                </div>
            `;
    } else if (profile.role === "recruiter") {
      html += `
                <div class="profile-modal-section">
                    <h4>About ${profile.name}</h4>
                    <p>${
                      profile.profileData.description || "No description provided."
                    }</p>
                </div>
                <div class="profile-modal-section">
                    <h4>Location</h4>
                    <p>${
                      profile.profileData.location || "Not specified."
                    }</p>
                </div>
                <div class="profile-modal-section">
                    <h4>Website</h4>
                    <p>${
                      profile.profileData.website
                        ? `<a href="${profile.profileData.website}" target="_blank">${profile.profileData.website}</a>`
                        : "Not provided."
                    }</p>
                </div>
            `;
    }

    modalBody.innerHTML = html;
  } catch (error) {
    console.error("Error loading user profile:", error);
    modalBody.innerHTML = `<div class="empty-state"><p>Could not load profile.</p></div>`;
  }
}

function closeUserProfileModal() {
  document.getElementById("userProfileModal").style.display = "none";
}

// --- 8. NOTIFICATION SYSTEM (Shared) ---

/**
 * Initializes real-time listeners for notifications.
 */
function initNotificationListeners() {
  // 1. Listen for new connection requests
  const connectionsListener = db
    .collection("connectionRequests")
    .where("receiverId", "==", currentUserId)
    .where("status", "==", "pending")
    .onSnapshot((snapshot) => {
      const connectionsDot = document.getElementById("connections-nav-dot");
      const requestsTabDot = document.getElementById("requests-tab-dot");
      if (snapshot.size > 0) {
        if (connectionsDot) connectionsDot.style.display = "block";
        if (requestsTabDot) requestsTabDot.style.display = "block";
      } else {
        if (connectionsDot) connectionsDot.style.display = "none";
        if (requestsTabDot) requestsTabDot.style.display = "none";
      }
    });

  // 2. Listen for general notifications (e.g., accepted requests)
  const notificationsListener = db
    .collection("notifications")
    .where("receiverId", "==", currentUserId)
    .where("read", "==", false)
    .orderBy("timestamp", "desc") // Get latest first
    .onSnapshot((snapshot) => {
      const bellDot = document.getElementById("notification-bell-dot");
      if (snapshot.size > 0) {
        if (bellDot) bellDot.style.display = "block";
        renderNotifications(snapshot.docs);
      } else {
        if (bellDot) bellDot.style.display = "none";
        renderNotifications([]);
      }
    });

  notificationListeners.push(connectionsListener, notificationsListener);
}

/**
 * Toggles the notification dropdown visibility.
 */
function toggleNotifications() {
  const dropdown = document.getElementById("notificationDropdown");
  dropdown.style.display =
    dropdown.style.display === "block" ? "none" : "block";
}

/**
 * Renders notification items in the dropdown.
 * @param {Array} docs - Array of notification documents.
 */
function renderNotifications(docs) {
  const container = document.getElementById("notificationList");
  if (docs.length === 0) {
    container.innerHTML = `<div class="empty-state" style="padding: 20px">
        <i class="fas fa-bell-slash"></i>
        <p>No new notifications</p>
      </div>`;
    return;
  }

  container.innerHTML = docs
    .map((doc) => {
      const notif = doc.data();
      return `
        <div class="notification-item ${!notif.read ? "unread" : ""}">
            <p>${notif.message}</p>
            <span>${formatDate(notif.timestamp)}</span>
        </div>
      `;
    })
    .join("");
}

/**
 * Marks all notifications as read.
 */
async function clearAllNotifications() {
  const batch = db.batch();
  const snapshot = await db
    .collection("notifications")
    .where("receiverId", "==", currentUserId)
    .where("read", "==", false)
    .get();

  snapshot.docs.forEach((doc) => {
    batch.update(doc.ref, { read: true });
  });
  await batch.commit();
  toggleNotifications();
}

/**
 * Creates a new notification in the database for a user.
 * @param {string} receiverId - The user ID to send the notification to.
 * @param {string} message - The notification message.
 */
async function createNotification(receiverId, message) {
  try {
    await db.collection("notifications").add({
      receiverId: receiverId,
      message: message,
      read: false,
      timestamp: firebase.firestore.FieldValue.serverTimestamp(),
    });
  } catch (error) {
    console.error("Error creating notification:", error);
  }
}

// --- 9. ADMIN (admin-dashboard.html) FUNCTIONS ---

let activityChartInstance,
  userRolesChartInstance,
  applicationStatusChartInstance;

async function loadDashboardStats() {
  try {
    const [usersSnap, jsSnap, recSnap, jobsSnap] = await Promise.all([
      db.collection("users").get(),
      db.collection("users").where("role", "==", "jobseeker").get(),
      db.collection("users").where("role", "==", "recruiter").get(),
      db.collection("jobs").where("status", "==", "active").get(),
    ]);

    document.getElementById("totalUsersCount").textContent = usersSnap.size;
    document.getElementById("totalJobseekersCount").textContent = jsSnap.size;
    document.getElementById("totalRecruitersCount").textContent = recSnap.size;
    document.getElementById("totalJobsCount").textContent = jobsSnap.size;

    loadRecentActivity();
  } catch (error) {
    console.error("Error loading dashboard stats:", error);
  }
}

async function loadAnalyticsCharts() {
  try {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [usersSnap, jobsSnap, jsSnap, recSnap, appSnap] = await Promise.all([
      db.collection("users").where("createdAt", ">=", thirtyDaysAgo).get(),
      db.collection("jobs").where("postedDate", ">=", thirtyDaysAgo).get(),
      db.collection("users").where("role", "==", "jobseeker").get(),
      db.collection("users").where("role", "==", "recruiter").get(),
      db.collection("applications").get(),
    ]);

    // Activity Chart
    const activityData = {};
    for (let i = 0; i < 30; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      activityData[d.toISOString().split("T")[0]] = { users: 0, jobs: 0 };
    }
    usersSnap.forEach((doc) => {
      const label = doc.data().createdAt?.toDate().toISOString().split("T")[0];
      if (activityData[label]) activityData[label].users++;
    });
    jobsSnap.forEach((doc) => {
      const label = doc.data().postedDate?.toDate().toISOString().split("T")[0];
      if (activityData[label]) activityData[label].jobs++;
    });
    const activityLabels = Object.keys(activityData).sort();
    const userCounts = activityLabels.map((label) => activityData[label].users);
    const jobCounts = activityLabels.map((label) => activityData[label].jobs);

    const activityCtx = document.getElementById("activityChart").getContext("2d");
    if (activityChartInstance) activityChartInstance.destroy();
    activityChartInstance = new Chart(activityCtx, {
      type: "line",
      data: {
        labels: activityLabels,
        datasets: [
          {
            label: "New Users",
            data: userCounts,
            borderColor: "rgba(54, 162, 235, 1)",
            fill: true,
          },
          {
            label: "New Jobs",
            data: jobCounts,
            borderColor: "rgba(75, 192, 192, 1)",
            fill: true,
          },
        ],
      },
      options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
    });

    // User Roles Chart
    const userRolesCtx = document
      .getElementById("userRolesChart")
      .getContext("2d");
    if (userRolesChartInstance) userRolesChartInstance.destroy();
    userRolesChartInstance = new Chart(userRolesCtx, {
      type: "bar",
      data: {
        labels: ["Job Seekers", "Recruiters"],
        datasets: [
          {
            label: "User Roles",
            data: [jsSnap.size, recSnap.size],
            backgroundColor: [
              "rgba(54, 162, 235, 0.6)",
              "rgba(255, 159, 64, 0.6)",
            ],
          },
        ],
      },
      options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
    });

    // Application Status Chart
    const statusCounts = {
      pending: 0,
      reviewed: 0,
      shortlisted: 0,
      rejected: 0,
    };
    appSnap.forEach((doc) => {
      if (statusCounts[doc.data().status] !== undefined)
        statusCounts[doc.data().status]++;
    });
    const appStatusCtx = document
      .getElementById("applicationStatusChart")
      .getContext("2d");
    if (applicationStatusChartInstance) applicationStatusChartInstance.destroy();
    applicationStatusChartInstance = new Chart(appStatusCtx, {
      type: "doughnut",
      data: {
        labels: ["Pending", "Reviewed", "Shortlisted", "Rejected"],
        datasets: [
          {
            data: [
              statusCounts.pending,
              statusCounts.reviewed,
              statusCounts.shortlisted,
              statusCounts.rejected,
            ],
            backgroundColor: [
              "rgba(255, 206, 86, 0.6)",
              "rgba(54, 162, 235, 0.6)",
              "rgba(75, 192, 192, 0.6)",
              "rgba(255, 99, 132, 0.6)",
            ],
          },
        ],
      },
      options: { maintainAspectRatio: false },
    });
  } catch (error) {
    console.error("Error loading charts:", error);
  }
}

async function loadRecentActivity() {
  const container = document.getElementById("recentActivityContainer");
  try {
    const [usersSnap, jobsSnap] = await Promise.all([
      db.collection("users").orderBy("createdAt", "desc").limit(5).get(),
      db.collection("jobs").orderBy("postedDate", "desc").limit(5).get(),
    ]);

    let activities = [];
    usersSnap.forEach((doc) =>
      activities.push({ date: doc.data().createdAt, type: "user", data: doc.data() })
    );
    jobsSnap.forEach((doc) =>
      activities.push({ date: doc.data().postedDate, type: "job", data: doc.data() })
    );

    activities.sort(
      (a, b) => (b.date?.toMillis() || 0) - (a.date?.toMillis() || 0)
    );

    if (activities.length === 0) {
      container.innerHTML = `<div class="empty-state"><p>No recent activity.</p></div>`;
      return;
    }

    container.innerHTML = activities
      .map(
        (act) => `
            <div style="padding: 15px; border-bottom: 1px solid var(--border-color); display: flex; align-items: center; gap: 15px;">
                <i class="fas ${
                  act.type === "user" ? "fa-user-plus" : "fa-briefcase"
                }" style="color: var(--primary-color);"></i>
                <div style="flex: 1;">
                    <p>${
                      act.type === "user"
                        ? `New ${act.data.role} registered: ${act.data.email}`
                        : `New job posted: ${act.data.title}`
                    }</p>
                    <p style="font-size: 12px; color: var(--light-text);">${formatDate(
                      act.date
                    )}</p>
                </div>
            </div>
        `
      )
      .join("");
  } catch (error) {
    console.error("Error loading recent activity:", error);
  }
}

async function loadUsers() {
  const container = document.getElementById("usersTableContainer");
  container.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading users...</p></div>`;
  try {
    const usersSnapshot = await db.collection("users").get();
    allUsers = [];
    for (const doc of usersSnapshot.docs) {
      const user = doc.data();
      let profile = {};
      if (user.role === "jobseeker") {
        const p = await db.collection("jobseekers").doc(user.userId).get();
        if (p.exists) profile = p.data();
      } else if (user.role === "recruiter") {
        const p = await db.collection("recruiters").doc(user.userId).get();
        if (p.exists) profile = p.data();
      }
      allUsers.push({ id: doc.id, ...user, profile });
    }
    renderUsers(allUsers);
  } catch (error) {
    console.error("Error loading users:", error);
  }
}

function renderUsers(users) {
  const container = document.getElementById("usersTableContainer");
  if (users.length === 0) {
    container.innerHTML = `<div class="empty-state"><p>No users found.</p></div>`;
    return;
  }
  container.innerHTML = `
    <table class="data-table">
        <thead>
            <tr>
                <th>Name/Company</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Joined</th>
                <th>Actions</th>
            </tr>
        </thead>
        <tbody>
            ${users
              .map((user) => {
                const name =
                  user.role === "jobseeker"
                    ? user.profile.fullName
                    : user.profile.companyName;
                return `
                <tr>
                    <td><strong>${name || "N/A"}</strong></td>
                    <td>${user.email}</td>
                    <td><span class="status-badge status-verified">${
                      user.role
                    }</span></td>
                    <td><span class="status-badge ${
                      user.status === "active"
                        ? "status-active"
                        : "status-suspended"
                    }">${user.status}</span></td>
                    <td>${formatDate(user.createdAt)}</td>
                    <td>
                        <div class="action-buttons">
                            <button class="btn btn-info btn-sm" onclick="viewUserDetails('${
                              user.id
                            }')"><i class="fas fa-eye"></i></button>
                            ${
                              user.status === "active"
                                ? `<button class="btn btn-danger btn-sm" onclick="suspendUser('${user.id}')"><i class="fas fa-ban"></i></button>`
                                : `<button class="btn btn-success btn-sm" onclick="activateUser('${user.id}')"><i class="fas fa-check"></i></button>`
                            }
                        </div>
                    </td>
                </tr>
            `;
              })
              .join("")}
        </tbody>
    </table>
  `;
}

function filterUsers() {
  const searchTerm = document.getElementById("userSearch").value.toLowerCase();
  const roleFilter = document.getElementById("userRoleFilter").value;
  const statusFilter = document.getElementById("userStatusFilter").value;

  let filtered = allUsers;
  if (searchTerm) {
    filtered = filtered.filter(
      (user) =>
        (user.profile.fullName || user.profile.companyName || "")
          .toLowerCase()
          .includes(searchTerm) ||
        user.email.toLowerCase().includes(searchTerm)
    );
  }
  if (roleFilter) {
    filtered = filtered.filter((user) => user.role === roleFilter);
  }
  if (statusFilter) {
    filtered = filtered.filter((user) => user.status === statusFilter);
  }
  renderUsers(filtered);
}

async function viewUserDetails(userId) {
  const user = allUsers.find((u) => u.id === userId);
  if (!user) return;

  let html = ``;
  if (user.role === "jobseeker") {
    html = `
            <div class="profile-modal-section">
                <h4>Job Seeker Profile</h4>
                <p><strong>Name:</strong> ${user.profile.fullName || "N/A"}</p>
                <p><strong>Email:</strong> ${user.email}</p>
                <p><strong>Phone:</strong> ${user.profile.phone || "N/A"}</p>
                <p><strong>Title:</strong> ${user.profile.title || "N/A"}</p>
                <p><strong>Location:</strong> ${
                  user.profile.location || "N/A"
                }</p>
            </div>
            <div class="profile-modal-section">
                <h4>Bio</h4>
                <p>${user.profile.bio || "N/A"}</p>
            </div>
        `;
  } else if (user.role === "recruiter") {
    html = `
            <div class="profile-modal-section">
                <h4>Recruiter Profile</h4>
                <p><strong>Company:</strong> ${
                  user.profile.companyName || "N/A"
                }</p>
                <p><strong>Email:</strong> ${user.email}</p>
                <p><strong>Phone:</strong> ${user.profile.phone || "N/A"}</p>
                <p><strong>Industry:</strong> ${
                  user.profile.industry || "N/A"
                }</p>
                <p><strong>Verified:</strong> ${
                  user.profile.verified ? "Yes" : "No"
                }</p>
            </div>
        `;
  }

  document.getElementById("userDetailsBody").innerHTML = html;
  document.getElementById("userDetailsModal").style.display = "block";
}

function closeUserDetailsModal() {
  document.getElementById("userDetailsModal").style.display = "none";
}

async function suspendUser(userId) {
  // Removed confirm
  await db.collection("users").doc(userId).update({ status: "suspended" });
  loadUsers();
}
async function activateUser(userId) {
  // Removed confirm
  await db.collection("users").doc(userId).update({ status: "active" });
  loadUsers();
}

async function loadAdminJobs() {
  const container = document.getElementById("jobsTableContainer");
  container.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading jobs...</p></div>`;
  try {
    const jobsSnapshot = await db
      .collection("jobs")
      .orderBy("postedDate", "desc")
      .get();
    allAdminJobs = jobsSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
    renderAdminJobs(allAdminJobs);
  } catch (error) {
    console.error("Error loading jobs:", error);
  }
}

function renderAdminJobs(jobs) {
  const container = document.getElementById("jobsTableContainer");
  container.innerHTML = `
    <table class="data-table">
        <thead>
            <tr>
                <th>Job Title</th>
                <th>Company</th>
                <th>Applications</th>
                <th>Status</th>
                <th>Posted</th>
                <th>Actions</th>
            </tr>
        </thead>
        <tbody>
            ${jobs
              .map(
                (job) => `
                <tr>
                    <td><strong>${job.title}</strong></td>
                    <td>${job.companyName}</td>
                    <td>${job.applicationsCount || 0}</td>
                    <td><span class="status-badge ${
                      job.status === "active"
                        ? "status-active"
                        : job.status === "flagged"
                        ? "status-suspended"
                        : "status-pending"
                    }">${job.status}</span></td>
                    <td>${formatDate(job.postedDate)}</td>
                    <td>
                        <div class="action-buttons">
                            ${
                              job.status !== "flagged"
                                ? `<button class="btn btn-warning btn-sm" onclick="flagJob('${job.id}', '${job.recruiterId}')"><i class="fas fa-flag"></i></button>`
                                : `<button class="btn btn-success btn-sm" onclick="unflagJob('${job.id}', '${job.recruiterId}')"><i class="fas fa-check"></i></button>`
                            }
                            <button class="btn btn-danger btn-sm" onclick="deleteJob('${
                              job.id
                            }')"><i class="fas fa-trash"></i></button>
                        </div>
                    </td>
                </tr>
            `
              )
              .join("")}
        </tbody>
    </table>
  `;
}

function filterJobs() {
  const searchTerm = document.getElementById("jobSearch").value.toLowerCase();
  const statusFilter = document.getElementById("jobStatusFilter").value;
  let filtered = allAdminJobs;
  if (searchTerm) {
    filtered = filtered.filter(
      (job) =>
        job.title.toLowerCase().includes(searchTerm) ||
        job.companyName.toLowerCase().includes(searchTerm)
    );
  }
  if (statusFilter) {
    filtered = filtered.filter((job) => job.status === statusFilter);
  }
  renderAdminJobs(filtered);
}

async function flagJob(jobId, recruiterId) {
    const reason = "Flagged by Admin"; // Removed prompt
    if (!reason) return;
    await db.collection("jobs").doc(jobId).update({ status: 'flagged' });
    await db.collection("flags").add({
        type: 'job',
        targetId: jobId,
        reason: reason,
        flaggedBy: currentUserId,
        timestamp: firebase.firestore.FieldValue.serverTimestamp(),
        resolved: false
    });
    // --- NEW: Notify recruiter ---
    await createNotification(recruiterId, `Your job post (ID: ${jobId}) has been flagged by an admin for: ${reason}`);
    loadAdminJobs();
}
async function unflagJob(jobId, recruiterId) {
    await db.collection("jobs").doc(jobId).update({ status: 'active' });
    // Resolve flag
    const flagSnap = await db.collection("flags").where("targetId", "==", jobId).where("resolved", "==", false).get();
    flagSnap.forEach(doc => doc.ref.update({ resolved: true }));
    // --- NEW: Notify recruiter ---
    await createNotification(recruiterId, `The flag on your job post (ID: ${jobId}) has been removed by an admin.`);
    loadAdminJobs();
}
async function deleteJob(jobId) {
    // Removed confirm
    await db.collection("jobs").doc(jobId).delete();
    loadAdminJobs();
}

async function loadPendingVerifications() {
  const container = document.getElementById("pendingVerificationsContainer");
  container.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading requests...</p></div>`;
  try {
    const snapshot = await db
      .collection("recruiters")
      .where("verificationStatus", "==", "pending")
      .get();

    if (snapshot.empty) {
      container.innerHTML = `<div class="empty-state"><p>No pending verifications.</p></div>`;
      return;
    }

    const requests = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
    container.innerHTML = `
    <table class="data-table">
        <thead>
            <tr>
                <th>Company</th>
                <th>Email</th>
                <th>GST</th>
                <th>Requested</th>
                <th>Actions</th>
            </tr>
        </thead>
        <tbody>
            ${requests
              .map(
                (req) => `
                <tr>
                    <td><strong>${req.companyName}</strong></td>
                    <td>${req.email}</td>
                    <td>${req.gst || "N/A"}</td>
                    <td>${formatDate(req.verificationRequestedAt)}</td>
                    <td>
                        <div class="action-buttons">
                            <button class="btn btn-success btn-sm" onclick="verifyCompany('${
                              req.id
                            }')"><i class="fas fa-check"></i> Approve</button>
                            <button class="btn btn-danger btn-sm" onclick="rejectVerification('${
                              req.id
                            }')"><i class="fas fa-times"></i> Reject</button>
                        </div>
                    </td>
                </tr>
            `
              )
              .join("")}
        </tbody>
    </table>
  `;
  } catch (error) {
    console.error("Error loading verifications:", error);
  }
}

async function verifyCompany(recruiterId) {
    await db.collection("recruiters").doc(recruiterId).update({
        verified: true,
        verificationStatus: 'verified'
    });
    // --- NEW: Notify recruiter ---
    await createNotification(recruiterId, "Congratulations! Your company profile has been verified.");
    // Removed alert
    loadPendingVerifications();
}
async function rejectVerification(recruiterId) {
    const reason = "Rejected by Admin"; // Removed prompt
    await db.collection("recruiters").doc(recruiterId).update({
        verified: false,
        verificationStatus: 'rejected',
        rejectionReason: reason || "Not specified"
    });
    // --- NEW: Notify recruiter ---
    await createNotification(recruiterId, `Your company verification was rejected. Reason: ${reason || "Not specified"}`);
    // Removed alert
    loadPendingVerifications();
}

/**
 * Loads flagged content with a real-time listener.
 */
function loadFlaggedContent() {
  const container = document.getElementById("flaggedContentContainer");
  container.innerHTML = `<div class="loading active"><div class="spinner"></div><p>Loading flags...</p></div>`;

  const listener = db
    .collection("flags")
    .where("resolved", "==", false)
    .onSnapshot(
      (snapshot) => {
        allFlags = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));

        if (allFlags.length === 0) {
          container.innerHTML = `<div class="empty-state"><p>No flagged content.</p></div>`;
          return;
        }

        container.innerHTML = `
    <table class="data-table">
        <thead>
            <tr>
                <th>Type</th>
                <th>Target ID</th>
                <th>Reason</th>
                <th>Date</th>
                <th>Actions</th>
            </tr>
        </thead>
        <tbody>
            ${allFlags
              .map(
                (flag) => `
                <tr>
                    <td>${flag.type}</td>
                    <td>${flag.targetId}</td>
                    <td>${flag.reason}</td>
                    <td>${formatDate(flag.timestamp)}</td>
                    <td>
                        <button class="btn btn-success btn-sm" onclick="resolveFlag('${
                          flag.id
                        }')">Resolve</button>
                    </td>
                </tr>
            `
              )
              .join("")}
        </tbody>
    </table>
  `;
      },
      (error) => {
        console.error("Error loading flags:", error);
        container.innerHTML = `<div class="empty-state"><p>Error loading flags.</p></div>`;
      }
    );

  notificationListeners.push(listener); // Add to listeners for cleanup
}

async function resolveFlag(flagId) {
  await db.collection("flags").doc(flagId).update({ resolved: true });
  // The onSnapshot listener in loadFlaggedContent will handle the UI update
}

function openFlagModal() {
  document.getElementById("flagModal").style.display = "block";
}
function closeFlagModal() {
  document.getElementById("flagModal").style.display = "none";
}

async function submitFlag(event) {
  event.preventDefault();
  const type = document.getElementById("flagType").value;
  const targetId = document.getElementById("flagTargetId").value;
  const reason = document.getElementById("flagReason").value;

  await db.collection("flags").add({
    type,
    targetId,
    reason,
    flaggedBy: currentUserId,
    timestamp: firebase.firestore.FieldValue.serverTimestamp(),
    resolved: false,
  });

  if (type === "job") {
    await db.collection("jobs").doc(targetId).update({ status: "flagged" });
  }

  // Removed alert
  closeFlagModal();
  // No manual refresh needed, onSnapshot will update the list
}

async function loadDatabaseStats() {
  // This is a simplified version. In a real app, this would be done
  // with aggregated data or cloud functions for performance.
  const container = document.getElementById("databaseStatsContainer");
  try {
    const [users, jobs, apps, msgs, flags, reqs] = await Promise.all([
      db.collection("users").get(),
      db.collection("jobs").get(),
      db.collection("applications").get(),
      db.collection("messages").get(),
      db.collection("flags").get(),
      db.collection("connectionRequests").get(),
    ]);

    container.innerHTML = `
            <ul style="list-style-type: disc; margin-left: 20px;">
                <li><strong>Users:</strong> ${users.size}</li>
                <li><strong>Jobs:</strong> ${jobs.size}</li>
                <li><strong>Applications:</strong> ${apps.size}</li>
                <li><strong>Messages:</strong> ${msgs.size}</li>
                <li><strong>Flags:</strong> ${flags.size}</li>
                <li><strong>Connection Requests:</strong> ${reqs.size}</li>
            </ul>
        `;
  } catch (error) {
    console.error("Error loading DB stats:", error);
  }
}

function exportData(collectionName) {
  alert(`Exporting ${collectionName}... (This is a demo)`);
}
function backupDatabase() {
  alert("Backing up database... (This is a demo)");
}
function generateReport(reportType) {
  alert(`Generating ${reportType} report... (Thisa is a demo)`);
}

// --- 10. MAIN ENTRY POINT (DOM LOADED) ---

document.addEventListener("DOMContentLoaded", () => {
  const bodyClass = document.body.classList[0];

  // --- NEW: Hamburger Menu Logic ---
  const hamburger = document.querySelector(".hamburger");
  const sidebar = document.querySelector(".sidebar");

  if (hamburger && sidebar) {
    hamburger.addEventListener("click", () => {
      sidebar.classList.toggle("active");
    });

    // Close sidebar when clicking a menu item on mobile
    sidebar.querySelectorAll(".menu-item").forEach(item => {
      item.addEventListener("click", () => {
        if (window.innerWidth <= 768) {
          sidebar.classList.remove("active");
        }
      });
    });
  }
  // --- END NEW ---


  // Global modal close listener
  window.onclick = function (event) {
    if (event.target.classList.contains("modal")) {
      event.target.style.display = "none";
    }
    // NEW: Close sidebar if clicking outside of it on mobile
    if (sidebar && sidebar.classList.contains("active") && !sidebar.contains(event.target) && hamburger && !hamburger.contains(event.target)) {
      if (window.innerWidth <= 768) {
        sidebar.classList.remove("active");
      }
    }
  };

  // Auth state listener
  auth.onAuthStateChanged(async (user) => {
    if (user) {
      // User is logged in
      currentUser = user;
      currentUserId = user.uid;
      const userDoc = await db.collection("users").doc(user.uid).get();

      if (!userDoc.exists) {
        await auth.signOut();
        if (bodyClass !== "index-page") window.location.href = "index.html";
        return;
      }

      const userData = userDoc.data();
      currentUserRole = userData.role; // <-- NEW: Store the role reliably
      if (userData.status === "suspended") {
        // Removed alert
        console.error("Your account has been suspended. Please contact support.");
        await auth.signOut();
        if (bodyClass !== "index-page") window.location.href = "index.html";
        return;
      }

      const role = userData.role;
      const targetPageClass = `${role}-page`; // 'jobseeker-page', 'recruiter-page', 'admin-page'

      if (bodyClass === "index-page") {
        // Logged in, but on index page. Redirect.
        window.location.href = `${role}-dashboard.html`;
      } else if (bodyClass === targetPageClass) {
        // On the correct page, run init
        if (role === "jobseeker") initJobseekerDashboard();
        else if (role === "recruiter") initRecruiterDashboard();
        else if (role === "admin") initAdminDashboard();
      } else {
        // On the wrong page (e.g., jobseeker on admin page)
        // Sign out and redirect to index to be safe
        await auth.signOut();
        window.location.href = "index.html";
      }
    } else {
      // Not logged in
      currentUser = null;
      currentUserId = null;
      currentUserRole = null; // <-- NEW: Clear role
      if (bodyClass !== "index-page") {
        window.location.href = "index.html";
      }
      // No init needed for index page, functions are global
    }
  });
});

// --- 11. PAGE INITIALIZATION FUNCTIONS ---
// These are called by the auth listener when the user is verified
// to be on the correct, authenticated page.

function initJobseekerDashboard() {
  loadUserProfile();
  loadJobseekerJobs();
  loadJobseekerApplications();
  loadJobseekerMessages();
  loadFindUsers("jobseeker"); // Init 'Find' tab
  loadJobseekerConnectionRequests();
  loadMyConnections("jobseeker");
  initNotificationListeners();

  // Add listeners for profile edit button
  document
    .getElementById("editProfileBtn")
    .addEventListener("click", () => toggleProfileEdit("jobseeker", true));
  document
    .getElementById("saveProfileBtn")
    .addEventListener("click", saveProfile);
}

function initRecruiterDashboard() {
  loadRecruiterProfile();
  loadRecruiterJobs();
  loadRecruiterApplications();
  loadRecruiterMessages();
  loadFindUsers("recruiter"); // Init 'Find' tab
  loadRecruiterConnectionRequests();
  loadMyConnections("recruiter");
  loadStats();
  initNotificationListeners();

  // Add listeners for profile edit button
  document
    .getElementById("editProfileBtn")
    .addEventListener("click", () => toggleProfileEdit("recruiter", true));
  document
    .getElementById("saveProfileBtn")
    .addEventListener("click", saveCompanyProfile);
}

function initAdminDashboard() {
  loadDashboardStats();
  loadAnalyticsCharts();
  loadUsers();
  loadAdminJobs();
  loadPendingVerifications();
  loadFlaggedContent(); // This now sets up its own real-time listener
  loadDatabaseStats();
}