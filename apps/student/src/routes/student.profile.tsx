import { createFileRoute } from "@tanstack/react-router";
import { AlertCircle, Mail, MapPin, Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { EditableProfileField } from "../../../profile-field";
import { countryDisplayName } from "../../../countries";
import { getProfile, updateProfileAvatar, updateProfileField, uploadProfileImage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { StudentPageSkeleton } from "@/components/student-page-skeleton";
import { rememberEmailChangeForLogin } from "../../../email-change-login";
export const Route = createFileRoute("/student/profile")({
  component: Profile,
  pendingComponent: () => <StudentPageSkeleton variant="profile" />,
});

interface ProfileData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  country: string;
  bio: string;
  role: string;
  id: string;
  avatar: string | null;
}

const emptyProfile: ProfileData = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  dateOfBirth: "",
  country: "",
  bio: "",
  role: "Student",
  id: "",
  avatar: null,
};

function Profile() {
  const { user, setUser, logout } = useAuth();
  const [profile, setProfile] = useState(emptyProfile);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoSuccess, setPhotoSuccess] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const fullName = `${profile.firstName} ${profile.lastName}`.trim() || "Student";
  const avatar = profile.avatar ?? user?.avatar ?? null;

  useEffect(() => {
    let active = true;
    getProfile()
      .then((data) => {
        if (!active) return;
        setProfile({
          firstName: data?.first_name ?? "",
          lastName: data?.second_name ?? "",
          email: data?.email ?? "",
          phone: data?.phone ?? "",
          dateOfBirth:
            typeof data?.date_of_birth === "string" ? data.date_of_birth.slice(0, 10) : "",
          country: countryDisplayName(String(data?.country ?? "")),
          bio: data?.bio ?? "",
          role: data?.role ?? "Student",
          id: data?.id ?? "",
          avatar: data?.avatar ?? null,
        });
      })
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : "Could not load your profile.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function saveField(field: string, value: string, key: keyof ProfileData) {
    if (field === "email" && value.toLowerCase() === profile.email.trim().toLowerCase()) return;
    const result = await updateProfileField(field, value);
    if (field === "email") {
      rememberEmailChangeForLogin(value, result.emailPending);
      await logout();
      return;
    }
    setProfile((current) => ({ ...current, [key]: value }));
    if (user && (field === "first_name" || field === "second_name")) {
      const firstName = field === "first_name" ? value : profile.firstName;
      const secondName = field === "second_name" ? value : profile.lastName;
      setUser({
        ...user,
        first_name: firstName,
        last_name: secondName,
        full_name: `${firstName} ${secondName}`.trim(),
      });
    }
  }

  async function handlePhotoUpload(file?: File) {
    if (!file) return;
    setPhotoError(null);
    setPhotoSuccess(null);
    setPhotoUploading(true);
    try {
      const uploadedUrl = await uploadProfileImage(file);
      const savedAvatar = await updateProfileAvatar(uploadedUrl);
      setProfile((current) => ({ ...current, avatar: savedAvatar }));
      if (user) setUser({ ...user, avatar: savedAvatar });
      setPhotoFailed(false);
      setPhotoSuccess("Profile photo updated.");
    } catch (cause) {
      setPhotoError(
        cause instanceof Error ? cause.message : "Could not update your profile photo.",
      );
    } finally {
      setPhotoUploading(false);
    }
  }

  if (loading) return <StudentPageSkeleton variant="profile" />;

  return (
    <div className="professional-settings mx-auto min-h-[calc(100vh-4rem)] w-full max-w-[1240px] space-y-6 px-1 pb-24 sm:px-2 lg:pb-8">
      <main className="relative flex flex-col gap-5">
        <section className="settings-profile-hero overflow-hidden rounded-[20px] border border-[#dfe5e1] bg-card dark:border-[#293b30]">
          <div className="settings-profile-cover h-[72px] sm:h-24" aria-hidden="true" />
          <div className="relative px-5 pb-5 sm:px-7 sm:pb-6">
            <div className="relative z-10 -mt-12 flex flex-col items-center gap-4 text-center sm:-mt-[60px] sm:flex-row sm:items-end sm:gap-5 sm:text-left">
              <div className="settings-profile-avatar relative grid h-[92px] w-[92px] shrink-0 place-items-center overflow-hidden rounded-full border-4 border-white bg-gradient-to-br from-emerald-100 to-emerald-200 text-3xl font-bold text-[#0a5438] sm:h-[118px] sm:w-[118px]">
                {avatar && !photoFailed ? (
                  <img
                    src={avatar}
                    alt={`${fullName}'s profile`}
                    className="absolute inset-0 h-full w-full object-cover"
                    onError={() => setPhotoFailed(true)}
                  />
                ) : (
                  `${profile.firstName[0] ?? ""}${profile.lastName[0] ?? ""}`
                )}
              </div>

              <div className="min-w-0 flex-1 sm:pb-2">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <h1 className="text-2xl font-bold tracking-tight text-[#142019] dark:text-white">
                    {fullName}
                  </h1>
                  <span className="settings-role-badge rounded-full px-3 py-1 text-xs font-semibold">
                    {profile.role}
                  </span>
                </div>
                <div className="mt-4 grid w-full grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {profile.email && (
                    <a
                      href={`mailto:${profile.email}`}
                      className="settings-profile-detail min-w-0 sm:col-span-2 xl:col-span-1"
                    >
                      <span className="settings-profile-detail-icon">
                        <Mail className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="settings-profile-detail-copy">
                        <span className="settings-profile-detail-label">Email</span>
                        <span className="settings-profile-detail-value">{profile.email}</span>
                      </span>
                    </a>
                  )}
                  {profile.country && (
                    <div className="settings-profile-detail min-w-0">
                      <span className="settings-profile-detail-icon">
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="settings-profile-detail-copy">
                        <span className="settings-profile-detail-label">Location</span>
                        <span className="settings-profile-detail-value">{profile.country}</span>
                      </span>
                    </div>
                  )}
                  {profile.phone && (
                    <div className="settings-profile-detail min-w-0">
                      <span className="settings-profile-detail-icon">
                        <Phone className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="settings-profile-detail-copy">
                        <span className="settings-profile-detail-label">Phone</span>
                        <span className="settings-profile-detail-value">{profile.phone}</span>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {error && (
          <p
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
          >
            <AlertCircle className="h-4 w-4" />
            {error}
          </p>
        )}

        <div className="grid items-start gap-5 min-[1200px]:grid-cols-[1.8fr_1fr]">
          <section
            className="overflow-hidden rounded-[20px] border border-[#dfe5e1] bg-card dark:border-[#293b30]"
            aria-labelledby="personal-information-title"
          >
            <div className="border-b border-[#edf0ed] px-5 py-5 dark:border-[#293b30] sm:px-6">
              <h2
                id="personal-information-title"
                className="text-lg font-semibold text-[#17201a] dark:text-white"
              >
                Personal information
              </h2>
              <p className="mt-1 text-sm text-[#66736b] dark:text-[#a6b8aa]">
                Update the details shown on your student profile.
              </p>
            </div>
            <div className="space-y-6 p-5 sm:p-6">
              <div className="rounded-2xl border border-[#edf0ed] bg-[#fafcfb] p-4 dark:border-[#293b30] dark:bg-[#17251d]">
                <label className="settings-upload-zone flex flex-col gap-2">
                  <span className="text-sm font-semibold text-[#344239] dark:text-[#d1d5db]">
                    Profile photo
                  </span>
                  <span className="text-xs text-[#66736b] dark:text-[#a6b8aa]">
                    JPG or PNG. Choose a clear photo for your profile.
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={photoUploading}
                    onChange={(event) => {
                      const input = event.currentTarget;
                      const file = input.files?.[0];
                      input.value = "";
                      void handlePhotoUpload(file);
                    }}
                    className="mt-1 w-full rounded-xl border border-[#dfe5e1] bg-white px-3 py-2.5 text-sm text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-emerald-800 dark:border-[#34493a] dark:bg-[#111b16] dark:text-foreground"
                  />
                </label>
              </div>
              {photoUploading && (
                <p role="status" className="text-sm text-muted-foreground">
                  Uploading profile photo...
                </p>
              )}
              {photoError && (
                <p role="alert" className="text-sm text-destructive">
                  {photoError}
                </p>
              )}
              {photoSuccess && (
                <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">
                  {photoSuccess}
                </p>
              )}
              <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2">
                <EditableProfileField
                  label="First Name"
                  value={profile.firstName}
                  onSave={(value) => saveField("first_name", value, "firstName")}
                />
                <EditableProfileField
                  label="Second Name"
                  value={profile.lastName}
                  onSave={(value) => saveField("second_name", value, "lastName")}
                />
                <EditableProfileField
                  label="Email"
                  type="email"
                  value={profile.email}
                  onSave={(value) => saveField("email", value, "email")}
                />
                <EditableProfileField
                  label="Phone"
                  type="tel"
                  value={profile.phone}
                  onSave={(value) => saveField("phone", value, "phone")}
                />
                <EditableProfileField
                  label="Date of Birth"
                  type="date"
                  value={profile.dateOfBirth}
                  onSave={(value) => saveField("date_of_birth", value, "dateOfBirth")}
                />
                <EditableProfileField
                  label="Country"
                  type="country"
                  value={profile.country}
                  onSave={(value) => saveField("country", value, "country")}
                />
              </div>
            </div>
          </section>

          <aside className="flex flex-col gap-5">
            <section
              className="rounded-[20px] border border-[#dfe5e1] bg-card p-5 dark:border-[#293b30] sm:p-6"
              aria-labelledby="profile-bio-title"
            >
              <div className="mb-5 border-b border-[#edf0ed] pb-4 dark:border-[#293b30]">
                <h2
                  id="profile-bio-title"
                  className="text-lg font-semibold text-[#17201a] dark:text-white"
                >
                  Biography
                </h2>
                <p className="mt-1 text-sm text-[#66736b] dark:text-[#a6b8aa]">
                  Tell tutors a little about yourself.
                </p>
              </div>
              <EditableProfileField
                label="About you"
                type="textarea"
                value={profile.bio}
                onSave={(value) => saveField("bio", value, "bio")}
              />
            </section>

            <section
              className="rounded-[20px] border border-[#dfe5e1] bg-card p-5 dark:border-[#293b30] sm:p-6"
              aria-labelledby="account-details-title"
            >
              <h2
                id="account-details-title"
                className="mb-5 border-b border-[#edf0ed] pb-4 text-lg font-semibold text-[#17201a] dark:border-[#293b30] dark:text-white"
              >
                Account details
              </h2>
              <dl className="flex flex-col gap-4">
                <ProfileDetailRow label="Account Type" value={profile.role} />
                <ProfileDetailRow label="Student ID" value={profile.id || "Not available"} last />
              </dl>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}

function ProfileDetailRow({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-4 pb-3 ${last ? "" : "border-b border-gray-200 dark:border-border"}`}
    >
      <dt className="text-sm font-semibold text-[#166534] dark:text-emerald-300">{label}</dt>
      <dd className="text-right text-sm font-semibold text-foreground">{value}</dd>
    </div>
  );
}

export default Profile;
