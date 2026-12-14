<script setup>
import { ref, watch, getCurrentInstance } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { extractErrorMessage } from '@/lib/padi'
import ImageCropUploadModal from '@/components/ImageCropUploadModal.vue'

const router = useRouter()
const auth = useAuthStore()
const app = getCurrentInstance()

const name = ref('')
const avatar = ref('')
const showAvatarModal = ref(false)
const savingProfile = ref(false)

const passwordForm = ref({
  oldPassword: '',
  newPassword: '',
  passwordConfirm: '',
})
const savingPassword = ref(false)

watch(
  () => auth.user,
  (u) => {
    if (u) {
      name.value = u.name || ''
      avatar.value = u.avatar || ''
    }
  },
  { immediate: true }
)

async function onAvatarUploaded(url) {
  avatar.value = url
  savingProfile.value = true
  try {
    await auth.updateProfile({ avatar: url })
    app?.proxy?.$buefy?.toast.open({
      message: 'Avatar updated',
      type: 'is-success',
    })
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to update avatar'),
      type: 'is-danger',
    })
  } finally {
    savingProfile.value = false
  }
}

async function saveProfile() {
  if (!name.value.trim()) {
    app?.proxy?.$buefy?.toast.open({
      message: 'Name is required',
      type: 'is-warning',
    })
    return
  }
  savingProfile.value = true
  try {
    await auth.updateProfile({ name: name.value.trim() })
    app?.proxy?.$buefy?.toast.open({
      message: 'Profile updated successfully',
      type: 'is-success',
    })
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to update profile'),
      type: 'is-danger',
    })
  } finally {
    savingProfile.value = false
  }
}

async function handleChangePassword() {
  const { oldPassword, newPassword, passwordConfirm } = passwordForm.value
  if (newPassword !== passwordConfirm) {
    app?.proxy?.$buefy?.toast.open({
      message: 'New password confirmation does not match',
      type: 'is-warning',
    })
    return
  }

  savingPassword.value = true
  try {
    await auth.changePassword(oldPassword, newPassword, passwordConfirm)
    app?.proxy?.$buefy?.toast.open({
      message: 'Password changed! Please sign in again.',
      type: 'is-success',
      duration: 4000,
    })
    await auth.logout()
    router.replace({ name: 'auth' })
  } catch (err) {
    app?.proxy?.$buefy?.toast.open({
      message: extractErrorMessage(err, 'Failed to change password'),
      type: 'is-danger',
    })
  } finally {
    savingPassword.value = false
  }
}
</script>

<template>
  <div class="columns is-centered">
    <div class="column is-12">
      <div class="level mb-4">
        <div class="level-left">
          <div>
            <h1 class="title is-3 mb-1">My Profile</h1>
            <p class="is-size-6 has-text-grey">
              Update your avatar, display name, and account password.
            </p>
          </div>
        </div>
      </div>

      <div class="columns">
        <div class="column is-5">
          <div class="box has-text-centered p-5">
            <div class="avatar-preview mx-auto mb-3">
              <img v-if="avatar" :src="avatar" alt="Avatar" class="avatar-img" />
              <div v-else class="avatar-placeholder">
                {{ (auth.user?.name || auth.user?.email || 'U').charAt(0).toUpperCase() }}
              </div>
            </div>
            <p class="has-text-weight-bold is-size-5">
              {{ auth.user?.name || auth.user?.username }}
            </p>
            <p class="is-size-7 has-text-grey mb-4">{{ auth.user?.email }}</p>

            <b-button
              type="is-primary"
              outlined
              icon-left="camera"
              :loading="savingProfile"
              @click="showAvatarModal = true"
            >
              Change Avatar
            </b-button>
          </div>
        </div>

        <div class="column is-7">
          <div class="box p-5 mb-4">
            <h2 class="title is-5">Profile Information</h2>
            <form @submit.prevent="saveProfile">
              <b-field label="Display Name">
                <b-input
                  v-model="name"
                  placeholder="Your full name"
                  icon="account"
                  validation-message="Please fill out this field."
                  required
                />
              </b-field>
              <b-field label="Email">
                <b-input :model-value="auth.user?.email || ''" disabled icon="email" />
              </b-field>
              <b-button
                native-type="submit"
                type="is-primary"
                icon-left="content-save"
                :loading="savingProfile"
              >
                Save Name
              </b-button>
            </form>
          </div>

          <div class="box p-5">
            <h2 class="title is-5">Change Password</h2>
            <form @submit.prevent="handleChangePassword">
              <b-field label="Current Password">
                <b-input
                  v-model="passwordForm.oldPassword"
                  type="password"
                  password-reveal
                  required
                />
              </b-field>
              <b-field label="New Password">
                <b-input
                  v-model="passwordForm.newPassword"
                  type="password"
                  password-reveal
                  minlength="8"
                  required
                />
              </b-field>
              <b-field label="Confirm New Password">
                <b-input
                  v-model="passwordForm.passwordConfirm"
                  type="password"
                  password-reveal
                  minlength="8"
                  required
                />
              </b-field>
              <b-button
                native-type="submit"
                type="is-warning"
                icon-left="lock-reset"
                :loading="savingPassword"
              >
                Update Password
              </b-button>
            </form>
          </div>
        </div>
      </div>

      <ImageCropUploadModal
        v-model="showAvatarModal"
        bucket="avatars"
        lock-aspect-ratio="1:1"
        @uploaded="onAvatarUploaded"
      />
    </div>
  </div>
</template>

<style scoped>
.avatar-preview {
  width: 112px;
  height: 112px;
  border-radius: 50%;
  overflow: hidden;
  border: 3px solid #7957d5;
  box-shadow: 0 6px 18px rgba(121, 87, 213, 0.25);
}

.avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #5b21b6, #7957d5);
  color: #fff;
  font-size: 2.5rem;
  font-weight: 800;
}
</style>
