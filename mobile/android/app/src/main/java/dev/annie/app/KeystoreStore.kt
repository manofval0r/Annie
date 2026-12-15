package dev.annie.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import uniffi.annie_core.SecureStore

/**
 * Keeps text encrypted in the app's private files.
 *
 * The key is random and stored locked by another key that lives in Android's Keystore and can't
 * leave the phone. The Keystore is too slow to encrypt a whole conversation itself.
 */
class KeystoreStore(context: Context, name: String) : SecureStore {
    private val file = AtomicFile(File(context.filesDir, "$name.bin"))
    private val lockedKey = AtomicFile(File(context.filesDir, "key.bin"))

    @Synchronized
    override fun load(): String? =
        // Anything unreadable, including a Keystore that isn't ready, means "nothing saved" for now.
        // The files are left alone so a later try can still succeed.
        runCatching { String(decrypt(key(), file.readFully()), Charsets.UTF_8) }.getOrNull()

    @Synchronized
    override fun save(value: String?) {
        // An exception here would go straight into the Rust core, so a failed save is dropped.
        // What matters is kept in memory, and the next change tries again.
        runCatching {
            if (value == null) file.delete() else file.put(encrypt(key(), value.toByteArray(Charsets.UTF_8)))
        }
    }

    private fun key(): SecretKey = synchronized(KeystoreStore::class.java) {
        cachedKey ?: (unlockKey() ?: newKey()).also { cachedKey = it }
    }

    /** Null only when there has never been a key. A key that exists but can't be read is an error. */
    private fun unlockKey(): SecretKey? {
        if (!lockedKey.baseFile.exists()) return null
        return try {
            SecretKeySpec(decrypt(keystoreKey(), lockedKey.readFully()), "AES")
        } catch (_: AEADBadTagException) {
            // The Keystore key was replaced, for example by a phone restore. This one can never be read again.
            null
        }
    }

    private fun newKey(): SecretKey {
        val bytes = ByteArray(32).also(SecureRandom()::nextBytes)
        lockedKey.put(encrypt(keystoreKey(), bytes))
        return SecretKeySpec(bytes, "AES")
    }

    private fun keystoreKey(): SecretKey {
        val keystore = KeyStore.getInstance(KEYSTORE).apply { load(null) }
        (keystore.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val spec = KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE).apply { init(spec) }.generateKey()
    }

    private companion object {
        const val KEYSTORE = "AndroidKeyStore"
        const val ALIAS = "annie-storage"
        const val AES_GCM = "AES/GCM/NoPadding"
        const val IV_SIZE = 12

        private var cachedKey: SecretKey? = null

        fun encrypt(key: SecretKey, plain: ByteArray): ByteArray {
            val cipher = Cipher.getInstance(AES_GCM).apply { init(Cipher.ENCRYPT_MODE, key) }
            return cipher.iv + cipher.doFinal(plain)
        }

        fun decrypt(key: SecretKey, saved: ByteArray): ByteArray {
            val cipher = Cipher.getInstance(AES_GCM).apply { init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, saved, 0, IV_SIZE)) }
            return cipher.doFinal(saved, IV_SIZE, saved.size - IV_SIZE)
        }

        /** Replaces the file whole, so a crash or full disk leaves the old one readable. */
        fun AtomicFile.put(bytes: ByteArray) {
            val out = startWrite()
            try {
                out.write(bytes)
                finishWrite(out)
            } catch (e: Exception) {
                failWrite(out)
                throw e
            }
        }
    }
}
