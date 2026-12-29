package expo.modules.mesaocr

import androidx.credentials.*
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

import android.graphics.BitmapFactory
import android.util.Base64
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MesaOcrModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MesaOcr")
    AsyncFunction("passkey") { register: Boolean, options: String, promise: Promise ->
      CoroutineScope(Dispatchers.Main).launch {
        try {
          val activity = requireNotNull(appContext.currentActivity)
          val manager = CredentialManager.create(activity)
          if (register) {
            val response = manager.createCredential(activity, CreatePublicKeyCredentialRequest(options))
            promise.resolve((response as CreatePublicKeyCredentialResponse).registrationResponseJson)
          } else {
            val request = GetCredentialRequest(listOf(GetPublicKeyCredentialOption(options)))
            val response = manager.getCredential(activity, request)
            promise.resolve((response.credential as PublicKeyCredential).authenticationResponseJson)
          }
        } catch (e: Exception) {
          promise.reject("E_PASSKEY", "Use sua senha ou tente novamente.", e)
        }
      }
    }
    AsyncFunction("read") { uri: String, promise: Promise ->
      try {
        val bytes = Base64.decode(uri.substringAfter(','), Base64.DEFAULT)
        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
        while (maxOf(opts.outWidth, opts.outHeight) / opts.inSampleSize.coerceAtLeast(1) > 3000) {
          opts.inSampleSize = opts.inSampleSize.coerceAtLeast(1) * 2
        }
        opts.inJustDecodeBounds = false
        val bitmap = requireNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts))
        val input = InputImage.fromBitmap(bitmap, 0)
        val reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        reader.process(input).addOnCompleteListener { task ->
          try {
            if (task.isSuccessful) promise.resolve(task.result.text)
            else promise.reject("E_READ", "Não foi possível ler esta página.", task.exception)
          } finally {
            reader.close()
            bitmap.recycle()
          }
        }
      } catch (e: Exception) {
        promise.reject("E_IMAGE", "Imagem inválida.", e)
      }
    }
  }
}
