Pod::Spec.new do |s|
  s.name           = 'ScreenGuard'
  s.version        = '1.0.0'
  s.summary        = 'Keeps chats and profiles out of screenshots'
  s.description    = 'Leaves the app out of screenshots and tells when the screen is recorded'
  s.author         = 'Tact'
  s.homepage       = 'https://tact.dating'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = "**/*.swift"
end
